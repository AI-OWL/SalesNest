"""
Auto-enqueue Hatch module → per-lesson course video jobs after theory content is generated.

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
from app.features.course_video.service import CourseVideoService, ModuleAlreadyHasVideo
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
    source_block_ids: Optional[Iterable[UUID]] = None,
) -> list[UUID]:
    """
    Create per-lesson video jobs for one or all modules on a course.
    Skips lessons that already have a playable video unless force=True.
    When source_block_ids is set, only those theory lessons are enqueued.
    Returns job ids that still need to run (queued / in-flight).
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
                from app.features.course_video.ensure_slots import ensure_lesson_video_slots

                ensure_lesson_video_slots(db, mod.id, heal_existing=not force)
                db.commit()
                wanted = {UUID(str(x)) for x in (source_block_ids or [])}
                if wanted:
                    for sid in wanted:
                        from app.models.hatch_module_content_blocks import HatchModuleContentBlock

                        belongs = (
                            db.query(HatchModuleContentBlock.id)
                            .filter(
                                HatchModuleContentBlock.id == sid,
                                HatchModuleContentBlock.module_id == mod.id,
                            )
                            .first()
                        )
                        if not belongs:
                            continue
                        job = svc.create_job(
                            org_id=organization_id,
                            module_id=mod.id,
                            initiated_by_id=initiated_by_id,
                            force=force,
                            source_block_id=sid,
                        )
                        if not force and job.status == "succeeded":
                            continue
                        job_ids.append(job.id)
                        logger.info(
                            "Auto-enqueued course video job=%s module=%s source=%s (%s)",
                            job.id,
                            mod.id,
                            job.source_block_id,
                            mod.title,
                        )
                    continue
                if not force and svc.module_has_playable_video(mod.id):
                    logger.info(
                        "Auto-enqueue skip module=%s — all lessons already have video",
                        mod.id,
                    )
                    continue
                jobs = svc.create_jobs_for_module(
                    org_id=organization_id,
                    module_id=mod.id,
                    initiated_by_id=initiated_by_id,
                    force=force,
                )
                for job in jobs:
                    if not force and job.status == "succeeded":
                        continue
                    job_ids.append(job.id)
                    logger.info(
                        "Auto-enqueued course video job=%s module=%s source=%s (%s)",
                        job.id,
                        mod.id,
                        job.source_block_id,
                        mod.title,
                    )
            except ModuleAlreadyHasVideo:
                logger.info("Auto-enqueue skip module=%s — all lessons covered", mod.id)
            except Exception:
                logger.exception(
                    "Auto-enqueue failed for module=%s course=%s",
                    mod.id,
                    course_id,
                )
    return job_ids


def _run_video_job_in_thread(job_id: UUID) -> None:
    from app.features.course_video.pipeline.orchestrator import run_video_job_sync

    try:
        run_video_job_sync(job_id)
    except Exception:
        logger.exception("Background course video job failed: %s", job_id)


async def _run_video_jobs_off_event_loop(job_ids: list[UUID]) -> None:
    """Remotion / macOS `say` must not run on uvicorn's event loop (freezes gap-fill HTTP)."""
    for jid in job_ids:
        await asyncio.to_thread(_run_video_job_in_thread, jid)


async def enqueue_module_videos_async(
    *,
    organization_id: UUID,
    course_id: UUID,
    module_ids: Optional[Iterable[UUID]] = None,
    initiated_by_id: Optional[UUID] = None,
    force: bool = False,
    run_inline: bool = False,
    source_block_ids: Optional[Iterable[UUID]] = None,
) -> list[UUID]:
    """
    Async wrapper: create jobs (SQS if configured).

    When SQS is unset:
    - ``run_inline=False`` (default): schedule in-process renders as background tasks
      so course / library generation can finish without waiting for Remotion.
    - ``run_inline=True``: await each job sequentially (scripts / explicit regen).
    """
    job_ids = await asyncio.to_thread(
        enqueue_module_videos,
        organization_id=organization_id,
        course_id=course_id,
        module_ids=module_ids,
        initiated_by_id=initiated_by_id,
        force=force,
        source_block_ids=source_block_ids,
    )
    if not job_ids:
        return job_ids

    queue = (getattr(settings, "COURSE_VIDEO_SQS_QUEUE_URL", None) or "").strip()
    frontend = (getattr(settings, "FRONTEND_URL", None) or "").lower()
    local_debug = bool(getattr(settings, "DEBUG", False)) and (
        "localhost" in frontend or "127.0.0.1" in frontend
    )

    if not queue or local_debug:
        if not run_inline:
            asyncio.create_task(
                _run_video_jobs_off_event_loop(job_ids),
                name=f"course-video-batch-{course_id}",
            )
            logger.info(
                "Scheduled %d in-process course video job(s) off the API event loop for course %s",
                len(job_ids),
                course_id,
            )
            return job_ids

        await _run_video_jobs_off_event_loop(job_ids)
        return job_ids

    # Prod with SQS: give the worker a head start, then API inline fallback.
    async def _delayed(jid: UUID) -> None:
        await asyncio.sleep(45)
        from app.models.hatch_module_video_job import HatchModuleVideoJob

        with get_db_session() as db:
            job = db.query(HatchModuleVideoJob).filter(HatchModuleVideoJob.id == jid).first()
            if not job or job.status != "queued":
                return
        logger.warning(
            "Auto-enqueued job %s still queued after 45s — API inline fallback",
            jid,
        )
        await asyncio.to_thread(_run_video_job_in_thread, jid)

    for jid in job_ids:
        asyncio.create_task(_delayed(jid), name=f"course-video-fallback-{jid}")
    return job_ids
