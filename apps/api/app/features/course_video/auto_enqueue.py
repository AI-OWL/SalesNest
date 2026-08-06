"""
Auto-enqueue Hatch module → course video jobs after theory content is generated.

Controlled by COURSE_VIDEO_AUTO_ENQUEUE (default true when SQS/S3 configured,
or when explicitly set true).
"""

from __future__ import annotations

import asyncio
import logging
from typing import Iterable, Optional
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.features.course_video.service import CourseVideoService
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)


def auto_enqueue_enabled() -> bool:
    if not bool(getattr(settings, "COURSE_VIDEO_ENABLED", True)):
        return False
    # Explicit setting always wins
    return bool(getattr(settings, "COURSE_VIDEO_AUTO_ENQUEUE", True))


def enqueue_module_videos(
    *,
    organization_id: UUID,
    course_id: UUID,
    module_ids: Optional[Iterable[UUID]] = None,
    initiated_by_id: Optional[UUID] = None,
    force: bool = False,
) -> list[UUID]:
    """
    Create video jobs for one or all modules on a course.
    Returns job ids created (or existing active jobs when force=False).
    """
    if not auto_enqueue_enabled():
        logger.debug("Course video auto-enqueue disabled")
        return []

    job_ids: list[UUID] = []
    with get_db_session() as db:
        q = db.query(HatchModule).filter(HatchModule.course_id == course_id)
        if module_ids is not None:
            ids = list(module_ids)
            if not ids:
                return []
            q = q.filter(HatchModule.id.in_(ids))
        modules = q.order_by(HatchModule.order_index.asc()).all()
        svc = CourseVideoService(db)
        for mod in modules:
            try:
                job = svc.create_job(
                    org_id=organization_id,
                    module_id=mod.id,
                    initiated_by_id=initiated_by_id,
                    force=force,
                )
                job_ids.append(job.id)
                logger.info(
                    "Auto-enqueued course video job=%s module=%s (%s)",
                    job.id,
                    mod.id,
                    mod.title,
                )
            except Exception:
                logger.exception(
                    "Auto-enqueue failed for module=%s course=%s",
                    mod.id,
                    course_id,
                )
    return job_ids


async def enqueue_module_videos_async(
    *,
    organization_id: UUID,
    course_id: UUID,
    module_ids: Optional[Iterable[UUID]] = None,
    initiated_by_id: Optional[UUID] = None,
    force: bool = False,
) -> list[UUID]:
    """
    Async wrapper: create jobs (SQS if configured).
    When SQS is unset, run the pipeline in-process sequentially so local/dev still works.
    """
    job_ids = await asyncio.to_thread(
        enqueue_module_videos,
        organization_id=organization_id,
        course_id=course_id,
        module_ids=module_ids,
        initiated_by_id=initiated_by_id,
        force=force,
    )
    if not job_ids:
        return job_ids

    queue = (getattr(settings, "COURSE_VIDEO_SQS_QUEUE_URL", None) or "").strip()
    if queue:
        return job_ids

    from app.features.course_video.pipeline.orchestrator import run_video_job

    for jid in job_ids:
        try:
            await run_video_job(jid)
        except Exception:
            logger.exception("In-process course video job failed: %s", jid)
    return job_ids
