"""In-process async jobs: library course outline + Hatch persistence (replace with Redis/worker in production)."""

from __future__ import annotations

import logging
import uuid
from typing import Any, Dict, List, Optional
from uuid import UUID

from starlette.concurrency import run_in_threadpool

from app.features.company_dna.library_course_gen import generate_library_course_outline
from app.features.company_dna.library_course_hatch_persist import (
    derive_library_audience_tag,
    persist_outline_to_hatch,
)
from app.features.company_dna.service import CompanyDnaSalesnestService
from app.features.hatch_courses.content_completion import module_has_complete_content

logger = logging.getLogger(__name__)

_svc = CompanyDnaSalesnestService()

_LIBRARY_COURSE_JOBS: Dict[str, Dict[str, Any]] = {}


def create_library_course_job(organization_id: UUID, user_id: UUID) -> str:
    job_id = str(uuid.uuid4())
    _LIBRARY_COURSE_JOBS[job_id] = {
        "organization_id": str(organization_id),
        "user_id": str(user_id),
        "status": "queued",
        "progress_pct": 0,
        "current_step": 0,
        "step_label": "Queued",
        "error": None,
        "course_id": None,
        "module_count": None,
        "modules_with_lessons": None,
        "content_warning": None,
    }
    return job_id


def get_library_course_job(job_id: str, organization_id: UUID) -> Optional[Dict[str, Any]]:
    job = _LIBRARY_COURSE_JOBS.get(job_id)
    if not job:
        return None
    if str(organization_id) != job.get("organization_id"):
        return None
    return job


def _job_public_view(job: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "status": job.get("status"),
        "progress_pct": int(job.get("progress_pct") or 0),
        "current_step": int(job.get("current_step") or 0),
        "step_label": job.get("step_label"),
        "error": job.get("error"),
        "course_id": job.get("course_id"),
        "module_count": job.get("module_count"),
        "modules_with_lessons": job.get("modules_with_lessons"),
        "content_warning": job.get("content_warning"),
    }


def _count_modules_with_lessons(course_id: UUID, organization_id: UUID) -> tuple[int, int]:
    """Return (modules_with_blocks, total_modules)."""
    from app.database import get_db_session
    from app.features.hatch_courses.service import HatchCourseService
    from app.models.hatch_modules import HatchModule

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


async def run_library_course_job(
    job_id: str,
    organization_id: UUID,
    user_id: UUID,
    *,
    pasted_text: str,
    wizard_brief: str = "",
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
) -> None:
    job = _LIBRARY_COURSE_JOBS.get(job_id)
    if not job:
        logger.error("library_course_job missing job row %s", job_id)
        return

    def _patch(**kwargs: Any) -> None:
        job.update(kwargs)

    try:
        _patch(status="running", progress_pct=5, current_step=1, step_label="Loading Company DNA")
        wire = await run_in_threadpool(_svc.get_or_create, organization_id)

        _patch(progress_pct=20, current_step=2, step_label="Designing curriculum with AI")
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
            audience_type=audience_type or "",
            team=team or "",
        )

        _patch(progress_pct=55, current_step=3, step_label="Saving course to Hatch")

        def _persist() -> Dict[str, Any]:
            la = (library_audience_override or "").strip()[:32] or None
            if not la:
                la = derive_library_audience_tag(audience)
            return persist_outline_to_hatch(
                organization_id,
                user_id,
                outline,
                library_audience=la,
                creation_brief=wizard_brief or "",
                difficulty=(difficulty or "standard").strip()[:32],
                expectations=(expectations or "").strip(),
            )

        result = await run_in_threadpool(_persist)

        course_uuid = UUID(str(result["course_id"]))
        module_count = int(result.get("module_count") or 0)
        content_warning: Optional[str] = None
        modules_ready = 0

        _patch(
            progress_pct=72, current_step=4, step_label="Writing lesson content for every module"
        )
        try:
            from app.features.hatch_courses.ai_content_generator import ContentGenerator

            gen = ContentGenerator(course_uuid, organization_id)
            await gen.generate_content(module_id=None)
            modules_ready, total = await run_in_threadpool(
                _count_modules_with_lessons, course_uuid, organization_id
            )
            if modules_ready < total:
                content_warning = (
                    f"Lesson content was only generated for {modules_ready} of {total} modules. "
                    "Open the course and use Generate on empty modules, or try again."
                )
                logger.warning(
                    "library_course_job %s: partial content %s/%s modules",
                    job_id,
                    modules_ready,
                    total,
                )
        except Exception as exc:
            logger.exception(
                "library_course_job %s: Hatch modules saved but AI content generation failed",
                job_id,
            )
            content_warning = (
                "Course outline was saved but lesson content generation failed. "
                "Open the course and tap Generate on modules without lessons."
            )
            modules_ready, _ = await run_in_threadpool(
                _count_modules_with_lessons, course_uuid, organization_id
            )

        _patch(
            status="complete",
            progress_pct=100,
            current_step=5,
            step_label="Done",
            course_id=result.get("course_id"),
            module_count=module_count,
            modules_with_lessons=modules_ready,
            content_warning=content_warning,
            error=None,
        )
    except Exception as e:
        logger.exception("library_course_job %s failed", job_id)
        msg = str(e).strip() or "Job failed"
        _patch(status="failed", error=msg[:2000], step_label="Failed")
