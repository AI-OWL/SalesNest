"""
Ensure every org has a DNA-backed new-hire course (Sales Ramp) and keep Module 1 in sync.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
from typing import Any, Dict, Optional
from uuid import UUID

from hatch.new_hire_bundles.registry import (
    is_dna_backed_module,
    module_needs_regen,
)
from app.database import get_db_session
from app.features.company_dna.company_overview_module import is_company_overview_module
from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.company_dna.role_impact_module import is_role_impact_module
from app.features.hatch_courses.new_hire_course import (
    NEW_HIRE_COURSE_META,
    NEW_HIRE_MODULE_SPECS,
    default_content_types_for_title,
    new_hire_static_course_template,
)
from app.features.hatch_courses.service import HatchCourseService
from app.models.hatch_config import HatchConfig
from app.models.hatch_courses import HatchCourse
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization
from app.models.company_dna import CompanyDna

logger = logging.getLogger(__name__)

PROGRAM_TITLE_SUFFIX = "Sales Ramp"
NEW_HIRE_MODULE_COUNT = len(NEW_HIRE_MODULE_SPECS)


def _org_slug_for_course_title(name: str) -> str:
    slug = re.sub(r"[^\w\-]+", "_", (name or "").strip().lower())
    slug = re.sub(r"_+", "_", slug).strip("_")
    return (slug[:48] or "client")


# In-process org → course content jobs (first-login / DNA sync)
_NEW_HIRE_CONTENT_JOBS: Dict[str, Dict[str, Any]] = {}
_ENSURE_LOCKS: Dict[str, asyncio.Lock] = {}


def dna_content_fingerprint(organization_id: UUID) -> str:
    ctx = build_full_generation_context(organization_id)
    return hashlib.sha256(ctx.encode("utf-8")).hexdigest()[:16]


def _resolve_org_name_for_course_title(organization_id: UUID) -> str:
    """Company display name for any org — DNA first, then Organization.name."""
    with get_db_session() as db:
        dna = (
            db.query(CompanyDna)
            .filter(CompanyDna.organization_id == organization_id)
            .first()
        )
        if dna and (dna.company_name or "").strip():
            return str(dna.company_name).strip()
        org = (
            db.query(Organization)
            .filter(Organization.id == organization_id)
            .first()
        )
        if org and (org.name or "").strip():
            return str(org.name).strip()
    return "client"


def build_new_hire_course_title(organization_id: UUID) -> str:
    """Canonical title for every client: `{org_slug}_new_hire`."""
    return f"{_org_slug_for_course_title(_resolve_org_name_for_course_title(organization_id))}_new_hire"


def _course_title_from_dna(organization_id: UUID) -> str:
    return build_new_hire_course_title(organization_id)


def _find_new_hire_course(db, organization_id: UUID) -> Optional[HatchCourse]:
    return (
        db.query(HatchCourse)
        .filter(
            HatchCourse.organization_id == organization_id,
            HatchCourse.library_audience == "new_hire",
        )
        .order_by(HatchCourse.updated_at.desc())
        .first()
    )


async def _build_full_scaffolding(organization_id: UUID) -> Dict[str, Any]:
    from app.features.hatch_courses.ai_flow_planner import plan_block_flows

    static = new_hire_static_course_template()
    try:
        planned = await plan_block_flows(
            organization_id,
            course_title=_course_title_from_dna(organization_id),
            course_description=NEW_HIRE_COURSE_META["description"],
            course_profile="new_hire",
        )
        return planned
    except Exception as e:
        logger.warning("plan_block_flows failed, using static template: %s", e)
        static["title"] = _course_title_from_dna(organization_id)
        return static


def get_new_hire_content_job(organization_id: UUID) -> Optional[Dict[str, Any]]:
    return _NEW_HIRE_CONTENT_JOBS.get(str(organization_id))


async def run_new_hire_content_generation(
    organization_id: UUID,
    course_id: UUID,
    *,
    module_ids: Optional[list[UUID]] = None,
    include_videos: bool = True,
) -> None:
    """Background: regenerate DNA-backed modules (all 13 on first login)."""
    job_key = str(organization_id)
    job = _NEW_HIRE_CONTENT_JOBS.setdefault(
        job_key,
        {
            "status": "running",
            "course_id": str(course_id),
            "modules_total": 0,
            "modules_done": 0,
            "error": None,
        },
    )
    try:
        with get_db_session() as db:
            q = (
                db.query(HatchModule)
                .filter(HatchModule.course_id == course_id)
                .order_by(HatchModule.order_index)
            )
            if module_ids:
                q = q.filter(HatchModule.id.in_(module_ids))
            mods = q.all()
            targets = [
                (m.id, (m.title or "").strip())
                for m in mods
                if is_dna_backed_module((m.title or "").strip())
            ]

        job["modules_total"] = len(targets)
        job["modules_done"] = 0

        course_id_for_videos = None
        for mid, title in targets:
            try:
                await regenerate_dna_backed_module(
                    organization_id, mid, include_videos=include_videos
                )
                if course_id_for_videos is None:
                    with get_db_session() as db:
                        mod = db.query(HatchModule).filter(HatchModule.id == mid).first()
                        if mod:
                            course_id_for_videos = mod.course_id
            except Exception:
                logger.exception(
                    "new_hire content generation failed for module %s (%s)",
                    mid,
                    title,
                )
            job["modules_done"] = int(job.get("modules_done") or 0) + 1

        # Safety net: ContentGenerator auto-enqueues; this covers older callers /
        # partial failures so every DNA-backed module still gets Watch videos.
        if include_videos and course_id_for_videos and targets:
            try:
                from app.features.course_video.auto_enqueue import enqueue_module_videos_async

                video_jobs = await enqueue_module_videos_async(
                    organization_id=organization_id,
                    course_id=course_id_for_videos,
                    module_ids=[mid for mid, _ in targets],
                    force=False,
                )
                if video_jobs:
                    logger.info(
                        "new_hire content generation: auto-enqueued %d video job(s)",
                        len(video_jobs),
                    )
            except Exception:
                logger.exception(
                    "new_hire content generation: video auto-enqueue failed (non-fatal)"
                )

        job["status"] = "complete"
    except Exception as e:
        logger.exception("run_new_hire_content_generation failed for org %s", organization_id)
        job["status"] = "failed"
        job["error"] = str(e)[:500]


def _ensure_lock_for(org_id: UUID) -> asyncio.Lock:
    key = str(org_id)
    lock = _ENSURE_LOCKS.get(key)
    if lock is None:
        lock = asyncio.Lock()
        _ENSURE_LOCKS[key] = lock
    return lock


def _resolve_course_display_title(
    organization_id: UUID, display_title: Optional[str] = None
) -> str:
    """Prefer admin-facing display title; fall back to `{org_slug}_new_hire`."""
    cleaned = (display_title or "").strip()[:255]
    if len(cleaned) >= 2:
        return cleaned
    return _course_title_from_dna(organization_id)


async def ensure_new_hire_program(
    organization_id: UUID,
    user_id: UUID,
    *,
    regenerate_module_one: bool = True,
    regenerate_module_two: bool = False,
    regenerate_module_three: bool = False,
    regenerate_module_four: bool = False,
    regenerate_all_dna_modules: bool = False,
    background_content: bool = True,
    display_title: Optional[str] = None,
    create_new: bool = False,
) -> Dict[str, Any]:
    """
    Create or refresh the org new-hire course (13 modules). Regenerates DNA-backed
    modules when empty/stale or when explicit regenerate_* flags are set.

    display_title: optional admin-facing name (wizard). When omitted, existing course
    titles are preserved on refresh; new courses use `{org_slug}_new_hire`.
    create_new: when True, always insert a new course row (wizard) instead of reusing
    the org singleton — keeps prior library courses visible.
    """
    async with _ensure_lock_for(organization_id):
        return await _ensure_new_hire_program_locked(
            organization_id,
            user_id,
            regenerate_module_one=regenerate_module_one,
            regenerate_module_two=regenerate_module_two,
            regenerate_module_three=regenerate_module_three,
            regenerate_module_four=regenerate_module_four,
            regenerate_all_dna_modules=regenerate_all_dna_modules,
            background_content=background_content,
            display_title=display_title,
            create_new=create_new,
        )


async def _ensure_new_hire_program_locked(
    organization_id: UUID,
    user_id: UUID,
    *,
    regenerate_module_one: bool,
    regenerate_module_two: bool,
    regenerate_module_three: bool,
    regenerate_module_four: bool,
    regenerate_all_dna_modules: bool,
    background_content: bool,
    display_title: Optional[str] = None,
    create_new: bool = False,
) -> Dict[str, Any]:
    course_service = HatchCourseService()
    fingerprint = dna_content_fingerprint(organization_id)
    preferred_title = _resolve_course_display_title(organization_id, display_title)

    existing_course_id: Optional[UUID] = None
    if not create_new:
        with get_db_session() as db:
            existing = _find_new_hire_course(db, organization_id)
            existing_course_id = existing.id if existing else None

    if existing_course_id and not create_new:
        course_id = existing_course_id
        # Preserve the admin-facing title on refresh. Only apply display_title when the
        # caller explicitly provided one (wizard rename / first-time naming).
        update_payload: Dict[str, Any] = {"library_audience": "new_hire"}
        if display_title and len(display_title.strip()) >= 2:
            update_payload["title"] = preferred_title
        course_service.update_course(course_id, organization_id, update_payload)
    else:
        created = course_service.create_course(
            organization_id,
            user_id,
            title=preferred_title,
            description=NEW_HIRE_COURSE_META["description"],
            library_audience="new_hire",
            idempotent=False if create_new else True,
        )
        course_id = UUID(str(created["id"]))
        # Belt-and-suspenders: new wizard courses stay draft (never Live) until publish.
        if create_new:
            with get_db_session() as db:
                row = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
                if row:
                    row.status = "draft"
                    row.published_at = None
                    db.flush()

    with get_db_session() as db:
        module_count = db.query(HatchModule).filter(HatchModule.course_id == course_id).count()

    expected_modules = len(NEW_HIRE_MODULE_SPECS)
    if module_count != expected_modules:
        static_fallback = new_hire_static_course_template()
        # Scaffolding title is only a fallback — create_modules_from_scaffolding preserves
        # an existing non-empty course title.
        static_fallback["title"] = preferred_title
        try:
            scaffolding = await _build_full_scaffolding(organization_id)
            scaffolding["title"] = preferred_title
            if len(scaffolding.get("modules") or []) != expected_modules:
                logger.warning(
                    "plan_block_flows returned %s modules, using static Sales Ramp template",
                    len(scaffolding.get("modules") or []),
                )
                scaffolding = static_fallback
        except Exception as e:
            logger.warning("plan_block_flows failed, using static Sales Ramp template: %s", e)
            scaffolding = static_fallback
        try:
            course_service.create_modules_from_scaffolding(course_id, organization_id, scaffolding)
        except ValueError as first_err:
            if scaffolding is static_fallback:
                raise
            logger.warning(
                "create_modules_from_scaffolding failed (%s), retrying static template",
                first_err,
            )
            course_service.create_modules_from_scaffolding(
                course_id, organization_id, static_fallback
            )

    module_ids_by_title: Dict[str, UUID] = {}
    with get_db_session() as db:
        mods = (
            db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .order_by(HatchModule.order_index)
            .all()
        )
        for m in mods:
            title = (m.title or "").strip()
            if title:
                module_ids_by_title[title.lower()] = m.id

        course_row = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
        if course_row:
            course_row.is_active = True
            # Wizard "create new" must never land as Live/published — keep as draft until
            # an admin explicitly publishes.
            if create_new:
                course_row.status = "draft"
                course_row.published_at = None
        cfg = db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        if cfg:
            progress = dict(cfg.setup_checklist_progress or {})
            progress["new_hire_program"] = {
                "course_id": str(course_id),
                "dna_content_fingerprint": fingerprint,
            }
            cfg.setup_checklist_progress = progress
            cfg.curriculum_generated = True
        db.flush()

    force_flags = {
        "company dna": regenerate_module_one,
        "your role and impact": regenerate_module_two,
        "understanding your icp": regenerate_module_three,
        "your pitch": regenerate_module_four,
    }

    modules_to_generate: list[UUID] = []
    for title_key, module_id in module_ids_by_title.items():
        if not is_dna_backed_module(title_key):
            continue
        with get_db_session() as db:
            needs = module_needs_regen(db, module_id, title_key)
        force = regenerate_all_dna_modules or force_flags.get(title_key, False)
        if needs or force:
            modules_to_generate.append(module_id)

    content_status = "idle"
    if modules_to_generate:
        if background_content:
            content_status = "generating"
            _NEW_HIRE_CONTENT_JOBS[str(organization_id)] = {
                "status": "queued",
                "course_id": str(course_id),
                "modules_total": len(modules_to_generate),
                "modules_done": 0,
                "error": None,
            }
        else:
            for module_id in modules_to_generate:
                await regenerate_dna_backed_module(organization_id, module_id)
            content_status = "complete"

    refreshed = course_service.get_course(course_id)
    return {
        "course_id": str(course_id),
        "course": refreshed,
        "company_dna_module_id": str(module_ids_by_title.get("company dna", "")) or None,
        "role_impact_module_id": str(module_ids_by_title.get("your role and impact", "")) or None,
        "icp_module_id": str(module_ids_by_title.get("understanding your icp", "")) or None,
        "pitch_module_id": str(module_ids_by_title.get("your pitch", "")) or None,
        "dna_fingerprint": fingerprint,
        "module_count": len(refreshed.get("modules") or []) if refreshed else 0,
        "content_generation_status": content_status,
        "modules_queued_for_generation": len(modules_to_generate),
        "background_content": background_content,
        "module_ids_to_generate": [str(x) for x in modules_to_generate],
    }


async def regenerate_dna_backed_module(
    organization_id: UUID,
    module_id: UUID,
    *,
    include_videos: bool = True,
) -> Dict[str, Any]:
    """Regenerate any DNA-backed new-hire module (modules 1–13)."""
    from hatch.new_hire_bundles.registry import clear_module_bundle_cache
    from app.features.hatch_courses.ai_content_generator import ContentGenerator

    with get_db_session() as db:
        mod = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not mod:
            raise ValueError("Module not found")
        title = mod.title or ""
        course_id: UUID = mod.course_id
        flow = default_content_types_for_title(title) or []
        if flow:
            mod.block_flow = flow
        spec = next(
            (s for s in NEW_HIRE_MODULE_SPECS if s["title"].lower() == title.strip().lower()),
            None,
        )
        if spec and spec.get("description"):
            mod.description = spec["description"]
        meta = dict(mod.module_metadata or {}) if isinstance(mod.module_metadata, dict) else {}
        meta["dna_stale"] = False
        meta["dna_backed_module"] = True
        meta["dna_context_at"] = dna_content_fingerprint(organization_id)
        mod.module_metadata = meta
        db.flush()

    clear_module_bundle_cache(organization_id, title)
    generator = ContentGenerator(course_id, organization_id)
    return await generator.generate_content(module_id=module_id, include_videos=include_videos)


async def regenerate_company_dna_module(organization_id: UUID, module_id: UUID) -> Dict[str, Any]:
    """Regenerate Module 1 — Company DNA."""
    with get_db_session() as db:
        mod = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if mod:
            meta = dict(mod.module_metadata or {}) if isinstance(mod.module_metadata, dict) else {}
            meta["company_dna_module"] = True
            meta["end_of_module_practice"] = {"enabled": False}
            mod.module_metadata = meta
            db.flush()
    return await regenerate_dna_backed_module(organization_id, module_id)


async def regenerate_role_impact_module(organization_id: UUID, module_id: UUID) -> Dict[str, Any]:
    return await regenerate_dna_backed_module(organization_id, module_id)


async def regenerate_icp_module(organization_id: UUID, module_id: UUID) -> Dict[str, Any]:
    return await regenerate_dna_backed_module(organization_id, module_id)


async def regenerate_pitch_module(organization_id: UUID, module_id: UUID) -> Dict[str, Any]:
    return await regenerate_dna_backed_module(organization_id, module_id)


async def sync_program_on_dna_change(organization_id: UUID, user_id: UUID) -> Dict[str, Any]:
    """
    Called after Company DNA save — refresh Sales Ramp scaffolding and queue lesson
    regeneration when the DNA fingerprint changed (non-blocking; use
    schedule_new_hire_content_from_result for the heavy generation pass).
    """
    from app.features.company_dna.crm_refresh import mark_draft_modules_dna_stale

    new_fp = dna_content_fingerprint(organization_id)
    mark_draft_modules_dna_stale(organization_id)

    with get_db_session() as db:
        cfg = db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        old_fp = None
        if cfg and isinstance(cfg.setup_checklist_progress, dict):
            prog = cfg.setup_checklist_progress.get("new_hire_program") or {}
            if isinstance(prog, dict):
                old_fp = prog.get("dna_content_fingerprint")

    needs_regen = old_fp != new_fp
    result = await ensure_new_hire_program(
        organization_id,
        user_id,
        regenerate_module_one=needs_regen,
        regenerate_module_two=needs_regen,
        regenerate_module_three=needs_regen,
        regenerate_module_four=needs_regen,
        regenerate_all_dna_modules=needs_regen,
        background_content=True,
    )
    result["dna_changed"] = needs_regen
    return result


def schedule_new_hire_content_from_result(
    background_tasks: Any,
    organization_id: UUID,
    ensure_result: Dict[str, Any],
) -> None:
    """Queue background lesson generation after ensure/sync (second background task)."""
    if ensure_result.get("content_generation_status") != "generating":
        return
    course_id_raw = ensure_result.get("course_id")
    module_ids_raw = ensure_result.get("module_ids_to_generate") or []
    if not course_id_raw or not module_ids_raw:
        return
    course_id = UUID(str(course_id_raw))
    module_ids = [UUID(x) for x in module_ids_raw]
    background_tasks.add_task(
        run_new_hire_content_generation,
        organization_id,
        course_id,
        module_ids=module_ids,
    )


def primary_org_user_id(organization_id: UUID) -> Optional[UUID]:
    """First profile on the org (org creator during onboarding)."""
    from app.models.profiles import Profile

    with get_db_session() as db:
        row = (
            db.query(Profile)
            .filter(Profile.organization_id == organization_id)
            .order_by(Profile.created_at.asc())
            .first()
        )
        return row.id if row else None


async def kickoff_new_hire_program_after_dna(
    organization_id: UUID,
    user_id: UUID,
) -> Dict[str, Any]:
    """
    Ensure Sales Ramp scaffolding exists and run lesson generation when modules need content.
    Used after onboarding, Company DNA saves, and post-enrichment refreshes.
    """
    result = await sync_program_on_dna_change(organization_id, user_id)
    if result.get("content_generation_status") != "generating":
        return result
    course_id_raw = result.get("course_id")
    module_ids_raw = result.get("module_ids_to_generate") or []
    if not course_id_raw or not module_ids_raw:
        return result
    await run_new_hire_content_generation(
        organization_id,
        UUID(str(course_id_raw)),
        module_ids=[UUID(x) for x in module_ids_raw],
        include_videos=False,
    )
    return result


def schedule_new_hire_program_sync(
    background_tasks: Any,
    organization_id: UUID,
    user_id: UUID,
) -> None:
    """
    Fast DNA → Sales Ramp sync in background, then lesson content generation.
    DNA HTTP handlers return immediately; poll /new-hire-program/content-status for progress.
    """

    async def _run() -> None:
        try:
            await kickoff_new_hire_program_after_dna(organization_id, user_id)
        except Exception:
            logger.exception("new-hire program sync after Company DNA update failed")

    background_tasks.add_task(_run)
