"""
Hatch Courses Routes - Endpoints for course creation, module CRUD,
AI wizard, content generation, and publishing
"""

from __future__ import annotations

import json
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from app.features.auth import AuthContext, require_admin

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
    ModuleCreate,
    ModuleReorderRequest,
    ModuleResponse,
    ModuleUpdate,
    PublishResponse,
    ScaffoldingResponse,
    SnapshotResponse,
    WizardAnswerRequest,
)
from .service import HatchCourseService

logger = logging.getLogger(__name__)

router = APIRouter()


def _require_uuid(raw: str, field: str) -> UUID:
    try:
        return UUID(str(raw).strip())
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid UUID format for {field}",
        ) from None


def _optional_uuid(raw: str | None, field: str) -> UUID | None:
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


# ============================================================
# Course endpoints
# ============================================================


@router.post("/create", response_model=CourseResponse)
async def create_course(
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
    )
    return course


# IMPORTANT: /active must be defined BEFORE /{course_id} to avoid path conflicts
@router.get("/active", response_model=CourseResponse)
async def get_active_course(
    auth: AuthContext = Depends(require_admin()),
):
    """Get the active published course for the organization."""
    service = HatchCourseService()
    course = service.get_active_course(auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="No active course found")
    return course


@router.get("/draft", response_model=CourseResponse)
async def get_draft_course(
    auth: AuthContext = Depends(require_admin()),
):
    """Get the latest draft course for the organization."""
    service = HatchCourseService()
    course = service.get_draft_course(auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="No draft course found")
    return course


@router.get("/static-scaffolding", response_model=ScaffoldingResponse)
async def get_static_scaffolding_preview(
    auth: AuthContext = Depends(require_admin()),
):
    """Return the live module structure from `course_template.get_static_scaffolding` (no DB).

    Used so the admin wizard preview matches what `approve-scaffolding` creates when
    `use_static_template` is true (the default).
    """
    from .course_template import get_static_scaffolding

    try:
        scaffolding = await get_static_scaffolding(organization_id=auth.org_id)
    except Exception:
        logger.exception("Static scaffolding preview failed")
        raise HTTPException(
            status_code=500,
            detail="Failed to generate static scaffolding preview",
        )
    return ScaffoldingResponse(
        scaffolding=scaffolding,
        message="Live static template (course_template.py)",
    )


@router.get("/list")
async def list_courses(
    auth: AuthContext = Depends(require_admin()),
):
    """List all courses for the organization."""
    service = HatchCourseService()
    courses = service.list_courses_for_org(auth.org_id)
    return courses


@router.get("/{course_id}", response_model=CourseResponse)
async def get_course(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Get full course with modules and content blocks."""
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return course


@router.put("/{course_id}", response_model=CourseResponse)
async def update_course(
    course_id: str,
    payload: CourseUpdate,
    auth: AuthContext = Depends(require_admin()),
):
    """Update course metadata (title, description)."""
    service = HatchCourseService()
    course = service.update_course(
        UUID(course_id), auth.org_id, payload.model_dump(exclude_none=True)
    )
    return course


@router.delete("/{course_id}")
async def delete_course(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Delete a draft or archived course (not published)."""
    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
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
async def publish_course(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Publish the course. Archives any previously published version."""
    service = HatchCourseService()
    result = service.publish_course(UUID(course_id), auth.org_id)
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
    """Submit answer to current wizard question, get next question or scaffolding."""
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
    """Force generate scaffolding from the current wizard conversation."""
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
    """Approve scaffolding and create module records from it."""
    service = HatchCourseService()
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    use_static = payload is None or getattr(payload, "use_static_template", True)
    if use_static:
        from app.features.hatch_courses.course_template import get_static_scaffolding
        from app.features.hatch_courses.wizard_flow_signals import extract_wizard_flow_signals

        wizard_signals = None
        try:
            conv = service.get_creation_conversation(UUID(course_id))
            if conv and conv.get("messages"):
                extracted = extract_wizard_flow_signals(conv["messages"])
                wizard_signals = extracted if extracted else None
        except Exception:
            logger.exception(
                "approve-scaffolding: wizard signal load/extract failed; continuing without signals"
            )
            wizard_signals = None

        try:
            scaffolding = await get_static_scaffolding(
                organization_id=auth.org_id,
                course_title=payload.title if payload else None,
                course_description=payload.description if payload else None,
                wizard_signals=wizard_signals,
            )
        except Exception:
            logger.exception("approve-scaffolding static flow planning failed")
            raise HTTPException(
                status_code=500,
                detail="Failed to generate scaffolding",
            )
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

    result = service.create_modules_from_scaffolding(UUID(course_id), auth.org_id, scaffolding)
    return result


# ============================================================
# Content generation
# ============================================================


@router.post("/{course_id}/generate-content", response_model=GenerateContentResponse)
async def generate_content(
    course_id: str,
    payload: GenerateContentRequest = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Generate AI content for modules (all or specific module)."""
    service = HatchCourseService()
    cid = _require_uuid(course_id, "course_id")
    course = service.get_course_for_org(cid, auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    module_id: UUID | None = None
    block_id: UUID | None = None
    if payload:
        if payload.module_id:
            module_id = _optional_uuid(payload.module_id, "module_id")
        if payload.block_id:
            block_id = _optional_uuid(payload.block_id, "block_id")

    if block_id and not module_id:
        raise HTTPException(
            status_code=400,
            detail="module_id is required when block_id is set",
        )

    try:
        from app.features.hatch_courses.ai_content_generator import ContentGenerator

        generator = ContentGenerator(cid, auth.org_id)

        if block_id:
            assert module_id is not None
            result = await generator.regenerate_single_block(module_id, block_id)
        else:
            result = await generator.generate_content(module_id=module_id)
        return result
    except ValueError as e:
        msg = str(e)
        lowered = msg.lower()
        if "not found" in lowered:
            raise HTTPException(status_code=404, detail=msg) from e
        if "openai_api_key" in lowered or "not configured" in lowered:
            raise HTTPException(status_code=503, detail=msg) from e
        raise HTTPException(status_code=400, detail=msg) from e
    except Exception as e:
        logger.error(f"Content generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


@router.post("/{course_id}/modules/from-document", response_model=ModuleResponse)
async def create_module_from_document(
    course_id: str,
    payload: CreateModuleFromDocumentRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Create a draft module from pasted document text (two-pass AI, document-grounded)."""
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


@router.post("/{course_id}/modules", response_model=ModuleResponse)
async def add_module(
    course_id: str,
    payload: ModuleCreate,
    auth: AuthContext = Depends(require_admin()),
):
    """Add a new module to the course."""
    service = HatchCourseService()
    module = service.add_module(UUID(course_id), auth.org_id, payload.model_dump(exclude_none=True))
    return module


@router.put("/{course_id}/modules/{module_id}", response_model=ModuleResponse)
async def update_module(
    course_id: str,
    module_id: str,
    payload: ModuleUpdate,
    auth: AuthContext = Depends(require_admin()),
):
    """Update a module's metadata and config."""
    service = HatchCourseService()
    module = service.update_module(
        UUID(course_id),
        UUID(module_id),
        auth.org_id,
        payload.model_dump(exclude_none=True),
    )
    return module


@router.delete("/{course_id}/modules/{module_id}")
async def delete_module(
    course_id: str,
    module_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Delete a module from the course."""
    service = HatchCourseService()
    service.delete_module(UUID(course_id), UUID(module_id), auth.org_id)
    return {"message": "Module deleted successfully"}


@router.put("/{course_id}/modules/reorder")
async def reorder_modules(
    course_id: str,
    payload: ModuleReorderRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Reorder modules within a course."""
    service = HatchCourseService()
    count = service.reorder_modules(
        UUID(course_id),
        auth.org_id,
        [item.model_dump() for item in payload.modules],
    )
    return {"message": "Modules reordered", "count": count}


# ============================================================
# Content Block CRUD
# ============================================================


@router.post("/modules/{module_id}/blocks", response_model=ContentBlockResponse)
async def add_content_block(
    module_id: str,
    payload: ContentBlockCreate,
    auth: AuthContext = Depends(require_admin()),
):
    """Add a content block to a module."""
    service = HatchCourseService()
    block = service.add_content_block(UUID(module_id), payload.model_dump(exclude_none=True))
    return block


@router.put("/modules/{module_id}/blocks/{block_id}", response_model=ContentBlockResponse)
async def update_content_block(
    module_id: str,
    block_id: str,
    payload: ContentBlockUpdate,
    auth: AuthContext = Depends(require_admin()),
):
    """Update a content block."""
    service = HatchCourseService()
    block = service.update_content_block(
        UUID(module_id),
        UUID(block_id),
        payload.model_dump(exclude_none=True),
    )
    return block


@router.delete("/modules/{module_id}/blocks/{block_id}")
async def delete_content_block(
    module_id: str,
    block_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Delete a content block."""
    service = HatchCourseService()
    service.delete_content_block(UUID(module_id), UUID(block_id))
    return {"message": "Block deleted successfully"}


@router.put("/modules/{module_id}/blocks/reorder")
async def reorder_blocks(
    module_id: str,
    payload: BlockReorderRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Reorder content blocks within a module."""
    service = HatchCourseService()
    count = service.reorder_blocks(
        UUID(module_id),
        [item.model_dump() for item in payload.blocks],
    )
    return {"message": "Blocks reordered", "count": count}


# ============================================================
# AI-assisted editing
# ============================================================


@router.post("/{course_id}/edit-with-ai/stream")
async def edit_with_ai_stream(
    course_id: str,
    payload: AiEditRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Stream SSE events during AI edit execution for live feedback."""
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
    """Send a plain English edit instruction. AI applies changes to the course."""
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
async def list_snapshots(
    course_id: str,
    module_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """List version history for a module."""
    service = HatchCourseService()
    # Auth: verify course belongs to org
    course = service.get_course_for_org(UUID(course_id), auth.org_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return service.list_snapshots(UUID(module_id))


@router.post(
    "/{course_id}/modules/{module_id}/snapshots",
    response_model=SnapshotResponse,
)
async def create_snapshot(
    course_id: str,
    module_id: str,
    payload: CreateSnapshotRequest = None,
    auth: AuthContext = Depends(require_admin()),
):
    """Manually save a version snapshot."""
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
async def restore_snapshot(
    course_id: str,
    module_id: str,
    snapshot_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Restore a module to a previous snapshot."""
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
