"""DB-backed async jobs: library course outline + Hatch persistence."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy import or_
from starlette.concurrency import run_in_threadpool

from app.bootstrap_paths import ensure_hatch_importable
from app.database import get_db_session
from app.features.company_dna.job_errors import humanize_library_course_job_error
from app.features.company_dna.library_course_gen import generate_library_course_outline
from app.features.company_dna.library_course_hatch_persist import (
    derive_library_audience_tag,
    persist_outline_to_hatch,
    title_from_wizard_brief,
)
from app.features.company_dna.service import CompanyDnaSalesnestService
from app.features.hatch_courses.content_completion import module_has_complete_content
from app.features.hatch_courses.service import HatchCourseService
from app.lib.human_copy import sanitize_library_course_start_inputs
from app.models.hatch_library_course_generation_job import HatchLibraryCourseGenerationJob
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)

_svc = CompanyDnaSalesnestService()
_CONTENT_MODULE_ATTEMPTS = 3
_CONTENT_RETRY_SLEEP_SEC = 2.0

# In-process cancel when admin deletes a draft while library generation is running.
_cancelled_library_course_ids: set[str] = set()


def cancel_library_course_generation(course_id: UUID) -> None:
    _cancelled_library_course_ids.add(str(course_id))


def library_course_generation_cancelled(course_id: UUID) -> bool:
    return str(course_id) in _cancelled_library_course_ids


def _utcnow():
    return datetime.now(timezone.utc)


def create_library_course_job(
    organization_id: UUID,
    user_id: UUID,
    *,
    placeholder_title: str,
    library_audience: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Create a draft course row immediately, then a job row pointing at it.
    Generation continues in a background task tied to this course_id.
    """
    svc = HatchCourseService()
    la = (library_audience or "").strip()[:32] or None
    resolved_title = (placeholder_title or "Generating course…")[:255]
    course = svc.create_course(
        organization_id=organization_id,
        created_by=user_id,
        title=resolved_title,
        description="Course generation in progress.",
        library_audience=la,
    )
    course_id = UUID(str(course["id"]))
    reused_draft = bool(course.get("reused_draft"))
    if reused_draft:
        logger.info(
            "library_course_job: reusing draft course_id=%s title=%r org=%s",
            course_id,
            resolved_title,
            organization_id,
        )

    with get_db_session() as db:
        job = HatchLibraryCourseGenerationJob(
            organization_id=organization_id,
            initiated_by_id=user_id,
            course_id=course_id,
            status="queued",
            progress_pct=0,
            current_step=0,
            step_label="Queued",
        )
        db.add(job)
        db.flush()
        job_id = str(job.id)

    return {
        "job_id": job_id,
        "course_id": str(course_id),
        "reused_draft": reused_draft,
    }


def get_library_course_job(job_id: str, organization_id: UUID) -> Optional[Dict[str, Any]]:
    try:
        jid = UUID(str(job_id).strip())
    except ValueError:
        return None
    with get_db_session() as db:
        job = (
            db.query(HatchLibraryCourseGenerationJob)
            .filter(
                HatchLibraryCourseGenerationJob.id == jid,
                HatchLibraryCourseGenerationJob.organization_id == organization_id,
            )
            .first()
        )
        if not job:
            return None
        return _job_to_dict(job)


def list_active_library_course_jobs(organization_id: UUID) -> List[Dict[str, Any]]:
    """Jobs still running — used to show Generating cards in Library."""
    with get_db_session() as db:
        rows = (
            db.query(HatchLibraryCourseGenerationJob)
            .filter(
                HatchLibraryCourseGenerationJob.organization_id == organization_id,
                HatchLibraryCourseGenerationJob.status.in_(("queued", "running")),
            )
            .order_by(HatchLibraryCourseGenerationJob.created_at.desc())
            .all()
        )
        return [_job_to_dict(r) for r in rows]


def list_course_generation_overlays(organization_id: UUID) -> Dict[str, Dict[str, Any]]:
    """Latest generation job per course (for Library list badges and progress)."""
    cutoff = _utcnow() - timedelta(days=14)
    with get_db_session() as db:
        rows = (
            db.query(HatchLibraryCourseGenerationJob)
            .filter(
                HatchLibraryCourseGenerationJob.organization_id == organization_id,
                or_(
                    HatchLibraryCourseGenerationJob.status.in_(("queued", "running")),
                    HatchLibraryCourseGenerationJob.updated_at >= cutoff,
                ),
            )
            .order_by(HatchLibraryCourseGenerationJob.updated_at.desc())
            .limit(400)
            .all()
        )
        out: Dict[str, Dict[str, Any]] = {}
        for row in rows:
            if not row.course_id:
                continue
            cid = str(row.course_id)
            if cid in out:
                continue
            out[cid] = _job_to_dict(row)
        return out


_STALE_RUNNING_JOB = timedelta(minutes=18)


def _job_to_dict(job: HatchLibraryCourseGenerationJob) -> Dict[str, Any]:
    warning = job.content_warning
    status = job.status
    if status in ("queued", "running"):
        updated = job.updated_at
        if updated is not None:
            if updated.tzinfo is None:
                updated = updated.replace(tzinfo=timezone.utc)
            if (_utcnow() - updated) > _STALE_RUNNING_JOB:
                warning = (
                    warning
                    or "Generation may have stopped (no progress in 18+ minutes). "
                    "If the API restarted or your machine slept, open Library — your draft course "
                    "is usually still there; use Generate on empty modules or start a new course."
                )
    return {
        "job_id": str(job.id),
        "status": status,
        "progress_pct": int(job.progress_pct or 0),
        "current_step": int(job.current_step or 0),
        "step_label": job.step_label,
        "error": job.error_detail,
        "course_id": str(job.course_id) if job.course_id else None,
        "module_count": job.module_count,
        "modules_with_lessons": job.modules_with_lessons,
        "content_warning": warning,
    }


def _patch_job(job_id: UUID, **kwargs: Any) -> None:
    with get_db_session() as db:
        row = (
            db.query(HatchLibraryCourseGenerationJob)
            .filter(HatchLibraryCourseGenerationJob.id == job_id)
            .first()
        )
        if not row:
            return
        for k, v in kwargs.items():
            if hasattr(row, k):
                setattr(row, k, v)
        row.updated_at = _utcnow()
        db.flush()


def _count_modules_with_lessons(course_id: UUID, organization_id: UUID) -> tuple[int, int]:
    svc = HatchCourseService()
    course = svc.get_course_for_org(course_id, organization_id)
    if not course:
        return 0, 0
    with get_db_session() as db:
        modules = (
            db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .order_by(HatchModule.order_index)
            .all()
        )
        total = len(modules)
        ready = sum(1 for m in modules if module_has_complete_content(db, m))
        return ready, total


def _list_incomplete_module_ids(course_id: UUID, organization_id: UUID) -> List[Tuple[UUID, str]]:
    """Return (module_id, title) for modules still missing lesson content."""
    svc = HatchCourseService()
    course = svc.get_course_for_org(course_id, organization_id)
    if not course:
        return []
    with get_db_session() as db:
        modules = (
            db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .order_by(HatchModule.order_index)
            .all()
        )
        out: List[Tuple[UUID, str]] = []
        for m in modules:
            if not module_has_complete_content(db, m):
                out.append((m.id, (m.title or "Module").strip() or "Module"))
        return out


async def _generate_library_lesson_content(
    course_uuid: UUID,
    organization_id: UUID,
    *,
    job_id: str,
    patch_job,
) -> Tuple[int, int, Optional[str]]:
    """
    Write lesson content for every module.

    Prompts / temps / models are unchanged. This only hardens execution:
      1) One bulk ContentGenerator pass (fast path).
      2) If any module is still empty — or bulk threw — generate those
         modules one-by-one with retries (isolates transient DB/OpenAI blips).
    """
    ensure_hatch_importable()
    from app.features.hatch_courses.ai_content_generator import ContentGenerator

    gen = ContentGenerator(course_uuid, organization_id)
    bulk_error: Optional[str] = None

    try:
        await gen.generate_content(module_id=None)
    except Exception as exc:
        bulk_error = humanize_library_course_job_error(exc)
        logger.exception(
            "library_course_job %s: bulk content generation failed (%s); "
            "falling back to per-module generation",
            job_id,
            bulk_error,
        )

    modules_ready, total = await run_in_threadpool(
        _count_modules_with_lessons, course_uuid, organization_id
    )
    incomplete = await run_in_threadpool(_list_incomplete_module_ids, course_uuid, organization_id)
    if not incomplete:
        return modules_ready, total, None

    logger.warning(
        "library_course_job %s: %s/%s modules still empty after bulk; "
        "retrying incomplete modules individually",
        job_id,
        len(incomplete),
        total,
    )
    patch_job(
        progress_pct=78,
        current_step=4,
        step_label=f"Retrying lesson content ({len(incomplete)} modules)",
    )

    module_failures: List[str] = []
    for mid, title in incomplete:
        last_err: Optional[str] = None
        for attempt in range(_CONTENT_MODULE_ATTEMPTS):
            try:
                await gen.generate_content(module_id=mid)
                last_err = None
                break
            except Exception as exc:
                last_err = humanize_library_course_job_error(exc)
                logger.warning(
                    "library_course_job %s: module %r content attempt %s/%s failed: %s",
                    job_id,
                    title,
                    attempt + 1,
                    _CONTENT_MODULE_ATTEMPTS,
                    last_err,
                )
                if attempt + 1 < _CONTENT_MODULE_ATTEMPTS:
                    await asyncio.sleep(_CONTENT_RETRY_SLEEP_SEC * (attempt + 1))
        if last_err:
            module_failures.append(f"{title}: {last_err}")

    modules_ready, total = await run_in_threadpool(
        _count_modules_with_lessons, course_uuid, organization_id
    )
    if modules_ready >= total and total > 0:
        return modules_ready, total, None

    detail = "; ".join(module_failures[:3]) if module_failures else bulk_error
    warning = (
        f"Lesson content was generated for {modules_ready} of {total} modules."
        + (f" {detail}" if detail else "")
        + " Open the course and use Generate on empty modules, or try again."
    )
    return modules_ready, total, warning


async def run_library_course_job(
    job_id: str,
    organization_id: UUID,
    user_id: UUID,
    *,
    pasted_text: str,
    wizard_brief: str = "",
    user_course_title: str = "",
    file_name: Optional[str],
    file_bytes: Optional[bytes],
    file_content_type: Optional[str],
    extract_goals: List[str],
    audience: List[str],
    outcome: str,
    format_pref: str,
    library_audience_override: Optional[str] = None,
    audience_type: str = "",
    team: str = "",
    difficulty: str = "standard",
    expectations: str = "",
    num_modules: int | None = None,
    lessons_per_module: int | None = None,
    duration_per_lesson: int | None = None,
    rag_session_id: str | None = None,
    approved_outline: dict | None = None,
) -> None:
    clean = sanitize_library_course_start_inputs(
        pasted_text=pasted_text or "",
        wizard_brief=wizard_brief or "",
        user_course_title=(user_course_title or "").strip(),
        outcome=outcome or "",
        audience_type=(audience_type or "").strip(),
        team=(team or "").strip(),
        expectations=(expectations or "").strip(),
        extract_goals=extract_goals,
        audience=audience,
    )
    pasted_text = clean["pasted_text"]
    wizard_brief = clean["wizard_brief"]
    user_course_title = clean["user_course_title"]
    outcome = clean["outcome"]
    audience_type = clean["audience_type"]
    team = clean["team"]
    expectations = clean["expectations"]
    extract_goals = clean["extract_goals"]
    audience = clean["audience"]

    try:
        jid = UUID(str(job_id).strip())
    except ValueError:
        logger.error("library_course_job invalid job_id %s", job_id)
        return

    with get_db_session() as db:
        job_row = (
            db.query(HatchLibraryCourseGenerationJob)
            .filter(
                HatchLibraryCourseGenerationJob.id == jid,
                HatchLibraryCourseGenerationJob.organization_id == organization_id,
            )
            .first()
        )
        if not job_row:
            logger.error("library_course_job missing job row %s", job_id)
            return
        course_uuid = job_row.course_id

    def _stop_if_cancelled() -> bool:
        if not library_course_generation_cancelled(course_uuid):
            return False
        _patch_job(
            jid,
            status="failed",
            error_detail="Course deleted.",
            step_label="Cancelled",
        )
        _cancelled_library_course_ids.discard(str(course_uuid))
        return True

    def _fail(msg: str) -> None:
        _patch_job(
            jid,
            status="failed",
            error_detail=humanize_library_course_job_error(msg)[:2000],
            step_label="Failed",
        )

    try:
        if _stop_if_cancelled():
            return
        _patch_job(
            jid,
            status="running",
            progress_pct=5,
            current_step=1,
            step_label="Loading Company Information",
        )
        wire = await run_in_threadpool(_svc.get_or_create, organization_id)
        if _stop_if_cancelled():
            return

        _patch_job(
            jid,
            progress_pct=20,
            current_step=2,
            step_label="Designing curriculum with AI",
        )
        from app.features.company_dna.library_course_wizard import coerce_approved_outline

        outline = coerce_approved_outline(approved_outline)
        if outline is None:
            outline = await generate_library_course_outline(
                wire,
                pasted_text=pasted_text or "",
                wizard_brief=wizard_brief or "",
                file_name=file_name,
                file_bytes=file_bytes,
                file_content_type=file_content_type,
                extract_goals=extract_goals,
                audience=audience,
                outcome=outcome or "",
                format_pref=format_pref or "mixed",
                difficulty=difficulty or "standard",
                audience_type=audience_type or "",
                team=team or "",
                num_modules=num_modules,
                lessons_per_module=lessons_per_module,
                duration_per_lesson=duration_per_lesson,
                rag_session_id=rag_session_id,
                course_title=user_course_title,
                expectations=expectations,
            )
        else:
            _patch_job(
                jid,
                progress_pct=40,
                current_step=2,
                step_label="Using approved course structure",
            )
        if _stop_if_cancelled():
            return

        from app.features.company_dna.library_course_wizard import collect_course_source_excerpt

        course_source_excerpt = await collect_course_source_excerpt(
            pasted_text=pasted_text or "",
            file_name=file_name,
            file_bytes=file_bytes,
            file_content_type=file_content_type,
            rag_session_id=rag_session_id,
            query=(wizard_brief or outcome or "")[:800],
            organization_id=organization_id,
        )

        _patch_job(
            jid,
            progress_pct=55,
            current_step=3,
            step_label="Saving course to Hatch",
        )

        def _persist() -> Dict[str, Any]:
            from app.features.company_dna.library_course_hatch_persist import (
                normalize_library_audience_tag,
            )

            la = (library_audience_override or "").strip()[:32] or None
            if la:
                la = normalize_library_audience_tag(la) or la
            if not la:
                la = derive_library_audience_tag(audience)
            return persist_outline_to_hatch(
                organization_id,
                user_id,
                outline,
                course_id=course_uuid,
                library_audience=la,
                creation_brief=wizard_brief or "",
                user_course_title=(user_course_title or "").strip(),
                difficulty=(difficulty or "standard").strip()[:32],
                expectations=(expectations or "").strip(),
                format_pref=format_pref or "mixed",
                course_source_excerpt=course_source_excerpt,
            )

        result = await run_in_threadpool(_persist)
        if _stop_if_cancelled():
            return
        module_count = int(result.get("module_count") or 0)
        if module_count == 0:
            _fail(
                "We could not build any modules for this course. "
                "Check Company Information and try again, or contact support if this keeps happening."
            )
            return

        course_row = await run_in_threadpool(
            HatchCourseService().get_course_for_org, course_uuid, organization_id
        )
        if not course_row:
            _fail(
                "Course outline could not be saved to your library. "
                "Try again, or contact support if this keeps happening."
            )
            return

        content_warning: Optional[str] = None
        modules_ready = 0

        if _stop_if_cancelled():
            return

        _patch_job(
            jid,
            progress_pct=72,
            current_step=4,
            step_label="Writing lesson content for every module",
        )
        try:
            modules_ready, total, content_warning = await _generate_library_lesson_content(
                course_uuid,
                organization_id,
                job_id=job_id,
                patch_job=lambda **kw: _patch_job(jid, **kw),
            )
            if content_warning:
                logger.warning(
                    "library_course_job %s: partial content %s/%s modules — %s",
                    job_id,
                    modules_ready,
                    total,
                    content_warning,
                )
        except ModuleNotFoundError as exc:
            logger.exception(
                "library_course_job %s: hatch AI package missing during content generation",
                job_id,
            )
            content_warning = humanize_library_course_job_error(exc)
            modules_ready, _ = await run_in_threadpool(
                _count_modules_with_lessons, course_uuid, organization_id
            )
        except Exception as exc:
            logger.exception(
                "library_course_job %s: modules saved but AI content generation failed",
                job_id,
            )
            content_warning = humanize_library_course_job_error(exc)
            modules_ready, _ = await run_in_threadpool(
                _count_modules_with_lessons, course_uuid, organization_id
            )

        final_status = "complete"
        if modules_ready == 0 and module_count > 0:
            final_status = "failed"
            content_warning = (
                content_warning
                or "No lesson content was generated. Open the course to generate modules manually."
            )
        elif modules_ready > 0 and modules_ready < module_count:
            # Partial success is still a usable course — keep complete + warning.
            final_status = "complete"

        course_row = await run_in_threadpool(
            HatchCourseService().get_course_for_org, course_uuid, organization_id
        )
        if not course_row:
            _fail(
                "Generation finished but the course record is missing from your library. "
                "Try again, or contact support if this keeps happening."
            )
            return

        _patch_job(
            jid,
            status=final_status,
            progress_pct=100,
            current_step=5,
            step_label="Done" if final_status == "complete" else "Failed",
            course_id=course_uuid,
            module_count=module_count,
            modules_with_lessons=modules_ready,
            content_warning=content_warning,
            error_detail=content_warning if final_status == "failed" else None,
        )
    except Exception as e:
        logger.exception("library_course_job %s failed", job_id)
        _fail(humanize_library_course_job_error(e))
