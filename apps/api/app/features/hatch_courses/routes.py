"""
Hatch Courses Routes - Endpoints for course creation, module CRUD,
Hatch, content generation, and publishing
"""

from __future__ import annotations

import asyncio
import copy
import json
import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.database import get_db_session
from app.features.auth import AuthContext, get_auth_context, require_admin
from app.features.auth.rbac import UserRole, has_minimum_role
from app.features.hatch_learning.data import HatchLearningData

from .schemas import (
    AiEditRequest,
    AiEditResponse,
    ApproveScaffoldingRequest,
    BlockReorderRequest,
    ContentBlockCreate,
    ContentBlockResponse,
    ContentBlockUpdate,
    CourseCreate,
    CourseResponse,
    CourseUpdate,
    CreateModuleFromDocumentRequest,
    CreateSnapshotRequest,
    GenerateContentRequest,
    GenerateContentResponse,
    LessonHatchAssistRequest,
    LessonHatchAssistResponse,
    ModuleCreate,
    ModuleReorderRequest,
    ModuleResponse,
    ModuleUpdate,
    PlanCustomModuleRequest,
    PlanCustomModuleResponse,
    PublishResponse,
    ScaffoldingResponse,
    SnapshotResponse,
    WizardAnswerRequest,
)
from .service import HatchCourseService

logger = logging.getLogger(__name__)

router = APIRouter()


async def require_course_read_access(
    course_id: str,
    auth: AuthContext = Depends(get_auth_context),
) -> AuthContext:
    """Admins/managers may read any org course; reps only if enrolled."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    if auth.is_admin:
        return auth
    if auth.role == "salesrep":
        cid = _require_uuid(course_id, "course_id")
        with get_db_session() as db:
            enrolled = HatchLearningData(db).get_active_enrollment_for_course(
                str(auth.user_id), cid
            )
        if enrolled:
            return auth
    raise HTTPException(status_code=403, detail="Admin access required")


def _require_uuid(raw: str, field: str) -> UUID:
    try:
        return UUID(str(raw).strip())
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid UUID format for {field}",
        ) from None


def _optional_uuid(raw: Optional[str], field: str) -> Optional[UUID]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    try:
        return UUID(s)
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid UUID format for {field}",
        ) from None


async def _run_course_content_generation(
    course_id: UUID,
    organization_id: UUID,
    module_id: Optional[UUID] = None,
    include_videos: bool = True,
) -> None:
    """Background task: create AI content blocks (full course or one module)."""
    _ = include_videos  # accepted for callers; video pipeline is no longer used
    logger.info(
        "[generate_content] Starting background generation course=%s module=%s",
        course_id,
        module_id,
    )
    try:
        from app.bootstrap_paths import ensure_hatch_importable

        ensure_hatch_importable()
        if module_id:
            from hatch.new_hire_bundles.registry import is_dna_backed_module

            from app.database import get_db_session
            from app.models.hatch_modules import HatchModule

            mod = None
            with get_db_session() as db:
                mod = (
                    db.query(HatchModule)
                    .filter(
                        HatchModule.id == module_id,
                        HatchModule.course_id == course_id,
                    )
                    .first()
                )
            title = (mod.title or "") if mod else ""
            from app.features.hatch_courses.course_pedagogy import is_custom_add_module_shell

            custom_module = bool(mod) and is_custom_add_module_shell(
                description=getattr(mod, "description", None) or "",
                block_flow=getattr(mod, "block_flow", None),
                module_metadata=getattr(mod, "module_metadata", None),
            )

            if mod and is_dna_backed_module(title) and not custom_module:
                from hatch.new_hire_program.service import regenerate_dna_backed_module

                result = await regenerate_dna_backed_module(organization_id, module_id)
            else:
                from app.features.hatch_courses.ai_content_generator import ContentGenerator

                generator = ContentGenerator(course_id, organization_id)
                result = await generator.generate_content(module_id=module_id)
        else:
            from app.features.hatch_courses.ai_content_generator import ContentGenerator

            generator = ContentGenerator(course_id, organization_id)
            result = await generator.generate_content(module_id=module_id)
        from app.features.company_dna.crm_refresh import clear_module_dna_stale

        if module_id:
            clear_module_dna_stale(module_id)
        else:
            from app.models.hatch_modules import HatchModule

            with get_db_session() as db:
                for row in db.query(HatchModule).filter(HatchModule.course_id == course_id).all():
                    clear_module_dna_stale(row.id)
        logger.info(
            "[generate_content] Background generation complete: %d module(s) for course %s",
            result.get("modules_generated", 0),
            course_id,
        )
        try:
            from app.bootstrap_paths import ensure_hatch_importable

            ensure_hatch_importable()
            from hatch.notifications.admin_inbox import notify_admin_module_generation_ready

            with get_db_session() as db:
                if module_id:
                    from app.models.hatch_modules import HatchModule

                    mod = (
                        db.query(HatchModule)
                        .filter(
                            HatchModule.id == module_id,
                            HatchModule.course_id == course_id,
                        )
                        .first()
                    )
                    if mod and str(getattr(mod, "status", "") or "") == "ready":
                        notify_admin_module_generation_ready(
                            db,
                            organization_id=organization_id,
                            module_title=mod.title or "Module",
                            module_id=mod.id,
                            course_id=course_id,
                        )
                        db.commit()
                else:
                    from app.models.hatch_modules import HatchModule

                    modules = (
                        db.query(HatchModule)
                        .filter(
                            HatchModule.course_id == course_id,
                            HatchModule.status == "ready",
                        )
                        .all()
                    )
                    for mod in modules:
                        notify_admin_module_generation_ready(
                            db,
                            organization_id=organization_id,
                            module_title=mod.title or "Module",
                            module_id=mod.id,
                            course_id=course_id,
                        )
                    if modules:
                        db.commit()
        except Exception as notify_err:
            logger.debug(
                "[generate_content] Admin module-ready notify failed (non-fatal): %s",
                notify_err,
            )
    except Exception as e:
        logger.error(
            "[generate_content] Background generation failed for course %s: %s",
            course_id,
            e,
            exc_info=True,
        )


_GENERATION_TASKS: set[asyncio.Task] = set()


def _content_generation_running(course_id: UUID) -> bool:
    prefix = f"hatch-gen-{course_id}"
    return any(
        not t.done() and str(t.get_name() or "").startswith(prefix) for t in _GENERATION_TASKS
    )


def cancel_course_content_generation(course_id: UUID) -> None:
    """Cancel in-process AI generation so course DELETE is not blocked on row locks."""
    needle = f"hatch-gen-{course_id}"
    for task in list(_GENERATION_TASKS):
        if task.done():
            continue
        name = str(task.get_name() or "")
        if not name.startswith(needle):
            continue
        task.cancel()
        logger.info("[generate_content] Cancelled in-flight generation for course %s", course_id)


def schedule_course_content_generation(
    background_tasks: BackgroundTasks,
    course_id: UUID,
    organization_id: UUID,
    *,
    module_id: Optional[UUID] = None,
    include_videos: bool = True,
) -> None:
    """Queue AI content generation (same path as POST .../generate-content)."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None
    if loop is not None and loop.is_running():
        task = loop.create_task(
            _run_course_content_generation(
                course_id,
                organization_id,
                module_id,
                include_videos,
            ),
            name=f"hatch-gen-{course_id}",
        )
        _GENERATION_TASKS.add(task)
        task.add_done_callback(_GENERATION_TASKS.discard)
        return
    background_tasks.add_task(
        _run_course_content_generation,
        course_id,
        organization_id,
        module_id,
        include_videos,
    )


_SCAFFOLDING_CACHE_PREFIX = "[SCAFFOLDING_CACHED]"


def _cached_scaffolding_from_messages(messages: Optional[list]) -> Optional[dict]:
    """Return the most recent valid cached scaffolding dict from creation messages, if any."""
    if not messages:
        return None
    for msg in reversed(messages):
        if msg.get("role") != "system":
            continue
        content = msg.get("content")
        if not isinstance(content, str) or not content.startswith(_SCAFFOLDING_CACHE_PREFIX):
            continue
        raw_json = content[len(_SCAFFOLDING_CACHE_PREFIX) :]
        try:
            data = json.loads(raw_json)
        except json.JSONDecodeError:
            continue
        modules = data.get("modules") if isinstance(data, dict) else None
        if isinstance(modules, list) and len(modules) > 0:
            return data
    return None


# ============================================================
# Course endpoints
# ============================================================


@router.post("/create", response_model=CourseResponse)
def create_course(
    payload: CourseCreate,
    auth: AuthContext = Depends(require_admin()),
):
    """Create a new draft course and initialize the creation conversation."""
    service = HatchCourseService()
    course = service.create_course(
        organization_id=auth.org_id,
        created_by=auth.user_id,
        title=payload.title or "Untitled Course",
        description=payload.description,
        library_audience=payload.library_audience,
    )
    return course


@router.get("/active", response_model=CourseResponse)
def get_active_course(
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.get_active_course(auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="No active course found")
    return course


@router.get("/draft", response_model=CourseResponse)
def get_draft_course(
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.get_draft_course(auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="No draft course found")
    return course


@router.get("/static-scaffolding", response_model=ScaffoldingResponse)
async def get_static_scaffolding_preview(
    auth: AuthContext = Depends(require_admin()),
    course_id: Optional[str] = Query(
        default=None,
        description=(
            "When set, wizard signals are extracted from the course conversation "
            "and included in flow planning. The result is also cached synchronously "
            "on the conversation so approve-scaffolding can skip the LLM call."
        ),
    ),
):
    """
    Generate and return the static scaffolding (course structure + block flows).

    When course_id is provided:
      1. Wizard signals are extracted from the course's creation conversation
         so the same emphasis modules are used here as in approve-scaffolding.
      2. The result is written synchronously to the conversation cache before
         returning — this guarantees approve-scaffolding finds a cache HIT.
    """
    from .course_template import get_static_scaffolding
    from .wizard_flow_signals import extract_wizard_flow_signals

    service = HatchCourseService()
    cache_course_id: Optional[UUID] = None
    wizard_signals: Optional[dict] = None

    if course_id is not None and str(course_id).strip():
        maybe_cid = _optional_uuid(str(course_id).strip(), "course_id")
        if maybe_cid is not None:
            try:
                if service.get_course_for_org(maybe_cid, auth.org_id):
                    cache_course_id = maybe_cid
            except PermissionError:
                cache_course_id = None

        # Extract wizard signals from the conversation so preview matches approve
        if cache_course_id is not None:
            try:
                conv = service.get_creation_conversation(cache_course_id)
                if conv and conv.get("messages"):
                    extracted = extract_wizard_flow_signals(conv["messages"])
                    wizard_signals = extracted if extracted else None
                    if wizard_signals:
                        logger.info(
                            "static-scaffolding: wizard signals extracted for course %s | "
                            "emphasis_modules=%s",
                            cache_course_id,
                            wizard_signals.get("emphasis_modules", []),
                        )
            except Exception:
                logger.warning(
                    "static-scaffolding: could not extract wizard signals for course %s",
                    cache_course_id,
                    exc_info=True,
                )
                wizard_signals = None

    library_audience: Optional[str] = None
    if cache_course_id is not None:
        try:
            cached_course = service.get_course_for_org(cache_course_id, auth.org_id)
            if cached_course:
                library_audience = cached_course.get("library_audience")
        except Exception:
            library_audience = None

    try:
        scaffolding = await get_static_scaffolding(
            organization_id=auth.org_id,
            wizard_signals=wizard_signals,
            library_audience=library_audience,
        )
    except Exception:
        logger.exception("Static scaffolding preview failed")
        raise HTTPException(status_code=500, detail="Failed to generate static scaffolding preview")

    # Write cache synchronously so approve-scaffolding always gets a HIT
    # This is a fast DB write (~10-50ms) — negligible after a 30s LLM call
    if cache_course_id is not None:
        cache_body = _SCAFFOLDING_CACHE_PREFIX + json.dumps(scaffolding, default=str)
        try:
            service.append_message(cache_course_id, "creation", "system", cache_body)
            logger.info(
                "static-scaffolding: cache written synchronously for course %s",
                cache_course_id,
            )
        except Exception:
            logger.warning(
                "static-scaffolding: cache write failed for course %s (non-fatal)",
                cache_course_id,
                exc_info=True,
            )

    return ScaffoldingResponse(
        scaffolding=scaffolding,
        message="Live static template (course_template.py)",
    )


@router.get("/list")
def list_courses(
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    courses = service.list_courses_for_org(auth.org_id)
    try:
        from app.features.company_dna.library_course_jobs import list_course_generation_overlays

        overlays = list_course_generation_overlays(auth.org_id)
        for row in courses:
            job = overlays.get(str(row.get("id") or ""))
            if not job:
                row["generation_status"] = None
                row["generation_progress_pct"] = None
                row["generation_step_label"] = None
                row["generation_warning"] = None
                continue
            st = job.get("status")
            mc = int(job.get("module_count") or 0)
            ml = int(job.get("modules_with_lessons") or 0)
            if st in ("queued", "running"):
                row["generation_status"] = st
                row["generation_progress_pct"] = job.get("progress_pct", 0)
                row["generation_step_label"] = job.get("step_label")
                row["generation_warning"] = None
            elif st == "failed" or (st == "complete" and mc > 0 and ml == 0):
                row["generation_status"] = "failed"
                row["generation_progress_pct"] = None
                row["generation_step_label"] = job.get("step_label") or "Generation incomplete"
                row["generation_warning"] = job.get("content_warning") or job.get("error")
            else:
                row["generation_status"] = None
                row["generation_progress_pct"] = None
                row["generation_step_label"] = None
                row["generation_warning"] = (
                    job.get("content_warning") if mc > 0 and ml < mc else None
                )
    except Exception:
        logger.warning("list_courses: could not attach generation job overlay", exc_info=True)
    return courses


@router.get("/{course_id}/exists")
def course_exists(
    course_id: str,
    auth: AuthContext = Depends(require_course_read_access),
):
    """Lightweight existence probe — used while async library generation is still writing."""
    service = HatchCourseService()
    if not service.course_exists_for_org(_require_uuid(course_id, "course_id"), auth.org_id):
        raise HTTPException(status_code=404, detail="Course not found")
    return {"id": course_id}


@router.get("/{course_id}", response_model=CourseResponse)
def get_course(
    course_id: str,
    auth: AuthContext = Depends(require_course_read_access),
):
    service = HatchCourseService()
    try:
        course = service.get_course_for_org(UUID(course_id), auth.org_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return course


@router.put("/{course_id}", response_model=CourseResponse)
def update_course(
    course_id: str,
    payload: CourseUpdate,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.update_course(
        UUID(course_id), auth.org_id, payload.model_dump(exclude_none=True)
    )
    return course


@router.post("/{course_id}/restore", response_model=CourseResponse)
def restore_course(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    try:
        return service.restore_course_to_draft(_require_uuid(course_id, "course_id"), auth.org_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        msg = str(e)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e


@router.delete("/{course_id}")
def delete_course(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    from app.features.company_dna.library_course_jobs import cancel_library_course_generation

    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
    cancel_library_course_generation(cid)
    cancel_course_content_generation(cid)
    try:
        service.delete_course(cid, auth.org_id)
        return {"message": "Course deleted successfully"}
    except ValueError as e:
        msg = str(e)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e


@router.post("/{course_id}/publish", response_model=PublishResponse)
def publish_course(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    try:
        result = service.publish_course(UUID(course_id), auth.org_id)
    except ValueError as e:
        msg = str(e)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    return result


# ============================================================
# Wizard endpoints
# ============================================================


@router.post("/{course_id}/wizard/next")
async def wizard_next(
    course_id: str,
    payload: WizardAnswerRequest,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(UUID(course_id), auth.org_id)
        result = await agent.process_answer(payload.answer)
        return result
    except Exception as e:
        logger.error(f"Wizard next failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


@router.post("/{course_id}/wizard/generate-scaffolding", response_model=ScaffoldingResponse)
async def generate_scaffolding(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(UUID(course_id), auth.org_id)
        result = await agent.generate_scaffolding()
        return result
    except Exception as e:
        logger.error(f"Generate scaffolding failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


@router.post("/{course_id}/approve-scaffolding", response_model=CourseResponse)
async def approve_scaffolding(
    course_id: str,
    payload: ApproveScaffoldingRequest = None,
    auth: AuthContext = Depends(require_admin()),
):
    """
    Approve scaffolding and create module records.

    Cache path (fast, ~2s): reads [SCAFFOLDING_CACHED] message written by
    GET /static-scaffolding — skips plan_block_flows entirely.

    Fallback path (~30s): calls plan_block_flows with wizard signals when
    no valid cache exists (first run, old client, or cache write failed).
    """
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    use_static = payload is None or getattr(payload, "use_static_template", True)
    if use_static:
        from app.features.hatch_courses.course_template import get_static_scaffolding
        from app.features.hatch_courses.wizard_flow_signals import extract_wizard_flow_signals

        wizard_signals: Optional[dict] = None
        cached_scaffolding: Optional[dict] = None
        cid = UUID(course_id)

        # Single DB read — extract both wizard signals and cached scaffolding
        try:
            conv = service.get_creation_conversation(cid)
            if conv and conv.get("messages"):
                messages = conv["messages"]
                extracted = extract_wizard_flow_signals(messages)
                wizard_signals = extracted if extracted else None
                cached_scaffolding = _cached_scaffolding_from_messages(messages)
        except Exception:
            logger.exception("approve-scaffolding: conversation load/extract failed")
            wizard_signals = None
            cached_scaffolding = None

        if cached_scaffolding is not None:
            # Fast path — use the cached scaffolding written by GET /static-scaffolding
            logger.info(
                "approve-scaffolding: static scaffolding cache HIT for course %s "
                "(skipping plan_block_flows)",
                course_id,
            )
            scaffolding = copy.deepcopy(cached_scaffolding)
            if payload and payload.title:
                scaffolding["title"] = payload.title
            if payload and payload.description:
                scaffolding["description"] = payload.description
        else:
            # Slow fallback — cache was not populated (old client, first run, write failed)
            logger.info(
                "approve-scaffolding: static scaffolding cache MISS for course %s "
                "— calling plan_block_flows (wizard_signals=%s)",
                course_id,
                bool(wizard_signals),
            )
            try:
                scaffolding = await get_static_scaffolding(
                    organization_id=auth.org_id,
                    course_title=payload.title if payload else None,
                    course_description=payload.description if payload else None,
                    wizard_signals=wizard_signals,
                    library_audience=(
                        course.get("library_audience")
                        if isinstance(course, dict)
                        else getattr(course, "library_audience", None)
                    ),
                )
            except Exception:
                logger.exception("approve-scaffolding static flow planning failed")
                raise HTTPException(status_code=500, detail="Failed to generate scaffolding")
    else:
        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(UUID(course_id), auth.org_id)
        scaffolding = agent.get_latest_scaffolding()
        if not scaffolding:
            raise HTTPException(
                status_code=400,
                detail="No scaffolding found. Complete the wizard first.",
            )
        if payload and payload.title:
            scaffolding["title"] = payload.title
        if payload and payload.description:
            scaffolding["description"] = payload.description

    cid = UUID(course_id)
    result = service.create_modules_from_scaffolding(cid, auth.org_id, scaffolding)
    return result


# ============================================================
# Content generation
# ============================================================


@router.post("/{course_id}/generate-content", response_model=GenerateContentResponse)
async def generate_content(
    course_id: str,
    background_tasks: BackgroundTasks,
    payload: GenerateContentRequest = None,
    auth: AuthContext = Depends(require_admin()),
):
    """
    Start AI content generation for modules.
    Returns immediately — generation runs in background.
    Poll /{course_id}/generate-content/status to check progress.
    """
    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
    course = service.get_course_for_org(cid, auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    module_id: Optional[UUID] = None
    block_id: Optional[UUID] = None
    include_videos = True
    if payload:
        if payload.module_id:
            module_id = _optional_uuid(payload.module_id, "module_id")
        if payload.block_id:
            block_id = _optional_uuid(payload.block_id, "block_id")
        include_videos = payload.include_videos

    if block_id and not module_id:
        raise HTTPException(status_code=400, detail="module_id is required when block_id is set")

    # Count modules that will be generated
    with get_db_session() as db:
        from app.models.hatch_modules import HatchModule

        q = db.query(HatchModule).filter(HatchModule.course_id == cid)
        if module_id:
            q = q.filter(HatchModule.id == module_id)
        module_count = q.count()

    # Single block regeneration — run synchronously (fast, ~10s)
    if block_id:
        try:
            from app.features.hatch_courses.ai_content_generator import ContentGenerator

            generator = ContentGenerator(cid, auth.org_id)
            result = await generator.regenerate_single_block(module_id, block_id)
            from app.features.company_dna.crm_refresh import clear_module_dna_stale

            clear_module_dna_stale(module_id)
            return GenerateContentResponse(
                modules_generated=result["modules_generated"],
                modules=result["modules"],
                status="complete",
                message="Block regenerated successfully.",
            )
        except ValueError as e:
            msg = str(e)
            if "not found" in msg.lower():
                raise HTTPException(status_code=404, detail=msg) from e
            raise HTTPException(status_code=400, detail=msg) from e
        except Exception as e:
            logger.error(f"Block regeneration failed: {e}")
            raise HTTPException(status_code=500, detail=f"Block regeneration failed: {str(e)}")

    # Full course/module generation — run in background, return immediately
    org_id = auth.org_id

    schedule_course_content_generation(
        background_tasks,
        cid,
        org_id,
        module_id=module_id,
        include_videos=include_videos,
    )

    return GenerateContentResponse(
        modules_generated=0,
        modules=[],
        status="generating",
        message=(
            f"Content generation started for {module_count} module(s). "
            f"This takes 60–90 seconds. "
            f"Poll /api/hatch/courses/{cid}/generate-content/status to check progress."
        ),
    )


@router.get("/{course_id}/generate-content/status")
def generation_status(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
    module_id: Optional[str] = Query(None),
):
    """Poll to check if background content generation is complete."""
    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
    course = service.get_course_for_org(cid, auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    target_id = _optional_uuid(module_id, "module_id") if module_id else None

    with get_db_session() as db:
        from app.features.hatch_courses.content_completion import module_has_complete_content
        from app.models.hatch_modules import HatchModule

        modules = db.query(HatchModule).filter(HatchModule.course_id == cid).all()
        total = len(modules)
        ready = sum(1 for m in modules if module_has_complete_content(db, m))
        target_ready = False
        target_block_count = 0
        if target_id:
            target = next((m for m in modules if m.id == target_id), None)
            if target is None:
                raise HTTPException(status_code=404, detail="Module not found")
            target_ready = module_has_complete_content(db, target)
            target_block_count = len(list(getattr(target, "content_blocks", None) or []))

    percent = round((ready / total) * 100) if total > 0 else 0
    job_running = _content_generation_running(cid)
    if job_running:
        status = "generating"
    elif target_id:
        status = "complete" if target_ready else "generating"
    else:
        status = "complete" if (ready >= total and total > 0) else "generating"

    return {
        "status": status,
        "job_running": job_running,
        "modules_ready": ready,
        "total_modules": total,
        "percent": percent,
        "module_ready": target_ready if target_id else None,
        "module_block_count": target_block_count if target_id else None,
    }


@router.post("/{course_id}/modules/from-document", response_model=ModuleResponse)
async def create_module_from_document(
    course_id: str,
    payload: CreateModuleFromDocumentRequest,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
    course = service.get_course_for_org(cid, auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        from app.features.hatch_courses.document_module_generator import (
            create_module_from_document as run_document_module,
        )

        module = await run_document_module(
            course_id=cid,
            organization_id=auth.org_id,
            document_text=payload.document_text,
            title_hint=payload.title_hint,
            block_count=payload.block_count or 6,
        )
        return module
    except ValueError as e:
        msg = str(e)
        lowered = msg.lower()
        if "not found" in lowered:
            raise HTTPException(status_code=404, detail=msg) from e
        if "openai_api_key" in lowered or "not configured" in lowered:
            raise HTTPException(status_code=503, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e
    except Exception as e:
        logger.error(f"Document module creation failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}") from e


# ============================================================
# Module CRUD
# ============================================================


@router.post("/{course_id}/modules/plan-structure", response_model=PlanCustomModuleResponse)
def plan_custom_module_structure_endpoint(
    course_id: str,
    payload: PlanCustomModuleRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Preview block_flow for Add module before the module row is created."""
    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
    course = service.get_course_for_org(cid, auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    exclude = _optional_uuid(payload.exclude_module_id, "exclude_module_id")
    from app.features.hatch_courses.custom_module_plan import (
        load_course_prior_material,
        plan_custom_module_structure,
    )

    with get_db_session() as db:
        prior = load_course_prior_material(db, cid, exclude_module_id=exclude)
    planned = plan_custom_module_structure(
        title=payload.title,
        description=payload.description,
        prior=prior,
    )
    return PlanCustomModuleResponse(
        block_flow=planned.block_flow,
        preview_lines=planned.preview_lines,
        rationale=planned.rationale,
        used_fallback=planned.used_fallback,
        sibling_count=prior.sibling_count,
        course_context_chars=prior.char_count,
        quiz_topics=planned.quiz_topics,
    )


@router.post("/{course_id}/modules", response_model=ModuleResponse)
def add_module(
    course_id: str,
    payload: ModuleCreate,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    module = service.add_module(UUID(course_id), auth.org_id, payload.model_dump(exclude_none=True))
    return module


# Static path must be registered before /modules/{module_id}, or "reorder" is parsed as a UUID.
@router.put("/{course_id}/modules/reorder")
def reorder_modules(
    course_id: str,
    payload: ModuleReorderRequest,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    count = service.reorder_modules(
        UUID(course_id),
        auth.org_id,
        [item.model_dump() for item in payload.modules],
    )
    return {"message": "Modules reordered", "count": count}


@router.put("/{course_id}/modules/{module_id}", response_model=ModuleResponse)
def update_module(
    course_id: str,
    module_id: str,
    payload: ModuleUpdate,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    try:
        module = service.update_module(
            UUID(course_id),
            UUID(module_id),
            auth.org_id,
            payload.model_dump(exclude_none=True),
        )
    except ValueError as e:
        msg = str(e)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    return module


@router.delete("/{course_id}/modules/{module_id}")
def delete_module(
    course_id: str,
    module_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    service.delete_module(UUID(course_id), UUID(module_id), auth.org_id)
    return {"message": "Module deleted successfully"}


# ============================================================
# Content Block CRUD
# ============================================================


@router.post("/modules/{module_id}/blocks", response_model=ContentBlockResponse)
def add_content_block(
    module_id: str,
    payload: ContentBlockCreate,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    block = service.add_content_block(UUID(module_id), payload.model_dump(exclude_none=True))
    return block


# Static path must be registered before /blocks/{block_id}, or "reorder" is parsed as a UUID.
@router.put("/modules/{module_id}/blocks/reorder")
def reorder_blocks(
    module_id: str,
    payload: BlockReorderRequest,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    count = service.reorder_blocks(UUID(module_id), [item.model_dump() for item in payload.blocks])
    return {"message": "Blocks reordered", "count": count}


@router.put("/modules/{module_id}/blocks/{block_id}", response_model=ContentBlockResponse)
def update_content_block(
    module_id: str,
    block_id: str,
    payload: ContentBlockUpdate,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    block = service.update_content_block(
        UUID(module_id), UUID(block_id), payload.model_dump(exclude_none=True)
    )
    return block


@router.post(
    "/{course_id}/modules/{module_id}/blocks/{block_id}/hatch-assist",
    response_model=LessonHatchAssistResponse,
)
async def lesson_hatch_assist_route(
    course_id: str,
    module_id: str,
    block_id: str,
    payload: LessonHatchAssistRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Ask Hatch about selected lesson text, or rewrite/insert copy and save the block."""
    from app.features.hatch_courses.lesson_hatch_assist import lesson_hatch_assist

    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
    mid = _require_uuid(module_id, "module_id")
    bid = _require_uuid(block_id, "block_id")
    course = service.get_course_for_org(cid, auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        result = await lesson_hatch_assist(
            auth.org_id,
            cid,
            mid,
            bid,
            mode=payload.mode,
            selected_text=payload.selected_text,
            user_message=payload.message or "",
            save=payload.save,
        )
        return LessonHatchAssistResponse(**result)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.exception("lesson_hatch_assist failed")
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.delete("/modules/{module_id}/blocks/{block_id}")
def delete_content_block(
    module_id: str,
    block_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    service.delete_content_block(UUID(module_id), UUID(block_id))
    return {"message": "Block deleted successfully"}


# ============================================================
# AI-assisted editing
# ============================================================


@router.post("/{course_id}/edit-with-ai/stream")
def edit_with_ai_stream(
    course_id: str,
    payload: AiEditRequest,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    from app.features.hatch_courses.ai_edit_agent import EditAgent

    agent = EditAgent(UUID(course_id), auth.org_id)

    async def event_generator():
        try:
            async for event in agent.process_instruction_streaming(payload.instruction):
                yield f"data: {json.dumps(event, default=str)}\n\n"
        except Exception as e:
            logger.error(f"AI edit stream error: {e}")
            yield f"data: {json.dumps({'event_type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "Access-Control-Allow-Origin": "*",
        },
    )


@router.post("/{course_id}/edit-with-ai", response_model=AiEditResponse)
async def edit_with_ai(
    course_id: str,
    payload: AiEditRequest,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    try:
        from app.features.hatch_courses.ai_edit_agent import EditAgent

        agent = EditAgent(UUID(course_id), auth.org_id)
        result = await agent.process_instruction(payload.instruction)
        return result
    except Exception as e:
        logger.error(f"AI edit failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI editing failed: {str(e)}")


# ============================================================
# Module Snapshots (Version History)
# ============================================================


@router.get(
    "/{course_id}/modules/{module_id}/snapshots",
    response_model=list[SnapshotResponse],
)
def list_snapshots(
    course_id: str,
    module_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return service.list_snapshots(UUID(module_id))


@router.post(
    "/{course_id}/modules/{module_id}/snapshots",
    response_model=SnapshotResponse,
)
def create_snapshot(
    course_id: str,
    module_id: str,
    payload: CreateSnapshotRequest = None,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    label = payload.label if payload else None
    return service.create_snapshot(UUID(module_id), trigger="manual", label=label)


@router.post(
    "/{course_id}/modules/{module_id}/snapshots/{snapshot_id}/restore",
    response_model=ModuleResponse,
)
def restore_snapshot(
    course_id: str,
    module_id: str,
    snapshot_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
    mid = _require_uuid(module_id, "module_id")
    sid = _require_uuid(snapshot_id, "snapshot_id")
    try:
        result = service.restore_snapshot(cid, mid, sid, auth.org_id)
        return result
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
