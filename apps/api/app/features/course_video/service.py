"""Job CRUD + enqueue for course video pipeline (per theory lesson)."""

from __future__ import annotations

import json
import logging
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.config import settings
from app.features.course_video.lesson_targets import (
    list_theory_lessons,
    module_all_lessons_have_video,
    module_lessons_missing_video,
    theory_has_playable_video,
)
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_module_video_job import HatchModuleVideoJob
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)


def _sqs_region(queue_url: str, fallback: Optional[str] = None) -> str:
    """Prefer the region embedded in the queue URL (sqs.us-east-2.amazonaws.com)."""
    host = (queue_url or "").split("/")[2] if "://" in (queue_url or "") else ""
    parts = host.split(".")
    if len(parts) >= 2 and parts[0] == "sqs":
        return parts[1]
    return (fallback or "us-east-2").strip() or "us-east-2"


ACTIVE_STATUSES = {
    "queued",
    "scripting",
    "narrating",
    "captioning",
    "composing",
    "rendering",
    "uploading",
}

LESSON_VIDEO_BLOCK_TYPE = "lesson_video"


class ModuleAlreadyHasVideo(Exception):
    def __init__(self, module_id: UUID):
        self.module_id = module_id
        super().__init__(f"Module {module_id} already has lesson videos for every theory block")


class CourseVideoService:
    def __init__(self, db: Session):
        self.db = db

    def get_job(self, job_id: UUID, org_id: UUID) -> Optional[HatchModuleVideoJob]:
        return (
            self.db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.id == job_id,
                HatchModuleVideoJob.organization_id == org_id,
            )
            .first()
        )

    def list_jobs_for_module(
        self, module_id: UUID, org_id: UUID, limit: int = 20
    ) -> list[HatchModuleVideoJob]:
        return (
            self.db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.module_id == module_id,
                HatchModuleVideoJob.organization_id == org_id,
            )
            .order_by(HatchModuleVideoJob.created_at.desc())
            .limit(limit)
            .all()
        )

    def list_jobs_for_course(
        self, course_id: UUID, org_id: UUID, limit: int = 300
    ) -> list[HatchModuleVideoJob]:
        return (
            self.db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.course_id == course_id,
                HatchModuleVideoJob.organization_id == org_id,
            )
            .order_by(HatchModuleVideoJob.created_at.desc())
            .limit(limit)
            .all()
        )

    def module_has_lesson_video(self, module_id: UUID) -> bool:
        row = (
            self.db.query(HatchModuleContentBlock.id)
            .filter(
                HatchModuleContentBlock.module_id == module_id,
                HatchModuleContentBlock.block_type == LESSON_VIDEO_BLOCK_TYPE,
            )
            .first()
        )
        return row is not None

    def latest_succeeded_job(self, module_id: UUID) -> Optional[HatchModuleVideoJob]:
        return (
            self.db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.module_id == module_id,
                HatchModuleVideoJob.status == "succeeded",
            )
            .order_by(HatchModuleVideoJob.created_at.desc())
            .first()
        )

    def module_has_playable_video(self, module_id: UUID) -> bool:
        """True when every theory/read lesson has a preceding playable video."""
        return module_all_lessons_have_video(self.db, module_id)

    def create_job(
        self,
        *,
        org_id: UUID,
        module_id: UUID,
        initiated_by_id: Optional[UUID],
        force: bool = False,
        source_block_id: Optional[UUID] = None,
    ) -> HatchModuleVideoJob:
        """
        Create (or reuse) a video job for one theory lesson (or legacy whole-module).

        When source_block_id is set, the job dramatizes that single read/theory block.
        """
        module = self.db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not module:
            raise ValueError("Module not found")

        if source_block_id is None:
            # Prefer per-lesson: if theory lessons exist, create jobs for missing ones
            # via create_jobs_for_module instead of a single module job.
            missing = module_lessons_missing_video(self.db, module_id)
            if missing and not force:
                # Caller should use create_jobs_for_module; keep single-job API working
                # by targeting the first missing lesson.
                source_block_id = missing[0].id
            elif not missing and not force and self.module_has_playable_video(module_id):
                succeeded = self.latest_succeeded_job(module_id)
                if succeeded:
                    return succeeded
                raise ModuleAlreadyHasVideo(module_id)

        if not force and source_block_id is not None:
            active = (
                self.db.query(HatchModuleVideoJob)
                .filter(
                    HatchModuleVideoJob.module_id == module_id,
                    HatchModuleVideoJob.source_block_id == source_block_id,
                    HatchModuleVideoJob.status.in_(list(ACTIVE_STATUSES)),
                )
                .first()
            )
            if active:
                # Re-publish in case the original SQS message was lost.
                if active.status == "queued":
                    self._enqueue(active)
                return active

            theory = (
                self.db.query(HatchModuleContentBlock)
                .filter(HatchModuleContentBlock.id == source_block_id)
                .first()
            )
            if theory and theory_has_playable_video(self.db, theory):
                succeeded = (
                    self.db.query(HatchModuleVideoJob)
                    .filter(
                        HatchModuleVideoJob.module_id == module_id,
                        HatchModuleVideoJob.source_block_id == source_block_id,
                        HatchModuleVideoJob.status == "succeeded",
                    )
                    .order_by(HatchModuleVideoJob.created_at.desc())
                    .first()
                )
                if succeeded:
                    return succeeded

        if not force and source_block_id is None:
            active = (
                self.db.query(HatchModuleVideoJob)
                .filter(
                    HatchModuleVideoJob.module_id == module_id,
                    HatchModuleVideoJob.status.in_(list(ACTIVE_STATUSES)),
                )
                .first()
            )
            if active:
                if active.status == "queued":
                    self._enqueue(active)
                return active
            succeeded = self.latest_succeeded_job(module_id)
            if succeeded:
                return succeeded
            if self.module_has_lesson_video(module_id):
                raise ModuleAlreadyHasVideo(module_id)

        if force:
            self.supersede_active_jobs(
                module_id=module_id,
                source_block_id=source_block_id,
            )

        job = HatchModuleVideoJob(
            organization_id=org_id,
            course_id=module.course_id,
            module_id=module_id,
            initiated_by_id=initiated_by_id,
            status="queued",
            step_label="Queued",
            progress_pct=0,
            source_block_id=source_block_id,
            use_llm_script=bool(force),
        )
        self.db.add(job)
        self.db.commit()
        self.db.refresh(job)
        self._enqueue(job)
        return job

    def create_jobs_for_module(
        self,
        *,
        org_id: UUID,
        module_id: UUID,
        initiated_by_id: Optional[UUID],
        force: bool = False,
    ) -> list[HatchModuleVideoJob]:
        """One job per theory lesson that still needs a video (or all if force)."""
        lessons = list_theory_lessons(self.db, module_id)
        if not lessons:
            # No theory blocks — fall back to one module-level job
            return [
                self.create_job(
                    org_id=org_id,
                    module_id=module_id,
                    initiated_by_id=initiated_by_id,
                    force=force,
                    source_block_id=None,
                )
            ]
        jobs: list[HatchModuleVideoJob] = []
        for theory in lessons:
            if not force and theory_has_playable_video(self.db, theory):
                continue
            jobs.append(
                self.create_job(
                    org_id=org_id,
                    module_id=module_id,
                    initiated_by_id=initiated_by_id,
                    force=force,
                    source_block_id=theory.id,
                )
            )
        return jobs

    def course_video_status(self, *, org_id: UUID, course_id: UUID) -> dict:
        modules = (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .order_by(HatchModule.order_index.asc())
            .all()
        )
        with_video = 0
        in_progress = 0
        missing = 0
        lessons_total = 0
        lessons_with_video = 0
        lessons_missing = 0
        for mod in modules:
            theories = list_theory_lessons(self.db, mod.id)
            lessons_total += len(theories)
            for t in theories:
                if theory_has_playable_video(self.db, t):
                    lessons_with_video += 1
                else:
                    lessons_missing += 1
            active = (
                self.db.query(HatchModuleVideoJob.id)
                .filter(
                    HatchModuleVideoJob.module_id == mod.id,
                    HatchModuleVideoJob.status.in_(list(ACTIVE_STATUSES)),
                )
                .first()
            )
            if active:
                in_progress += 1
            elif self.module_has_playable_video(mod.id):
                with_video += 1
            else:
                missing += 1
        jobs_in_progress = (
            self.db.query(HatchModuleVideoJob.id)
            .filter(
                HatchModuleVideoJob.course_id == course_id,
                HatchModuleVideoJob.status.in_(list(ACTIVE_STATUSES)),
            )
            .count()
        )
        return {
            "course_id": course_id,
            "modules_total": len(modules),
            "modules_with_video": with_video,
            "modules_in_progress": in_progress,
            "modules_missing_video": missing,
            "lessons_total": lessons_total,
            "lessons_with_video": lessons_with_video,
            "lessons_missing_video": lessons_missing,
            "jobs_in_progress": jobs_in_progress,
        }

    def enqueue_course_videos(
        self,
        *,
        org_id: UUID,
        course_id: UUID,
        initiated_by_id: Optional[UUID],
        force: bool = False,
        only_missing: bool = True,
    ) -> tuple[list[HatchModuleVideoJob], list[UUID], list[UUID]]:
        """
        Enqueue per-lesson video jobs for modules on a course.

        Returns (jobs_to_run, skipped_module_ids, failed_module_ids).
        """
        modules = (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .order_by(HatchModule.order_index.asc())
            .all()
        )
        jobs: list[HatchModuleVideoJob] = []
        skipped: list[UUID] = []
        failed: list[UUID] = []
        for mod in modules:
            try:
                if only_missing and not force and self.module_has_playable_video(mod.id):
                    skipped.append(mod.id)
                    continue

                created = self.create_jobs_for_module(
                    org_id=org_id,
                    module_id=mod.id,
                    initiated_by_id=initiated_by_id,
                    force=force,
                )
                if not created:
                    skipped.append(mod.id)
                    continue
                for job in created:
                    if not force and job.status == "succeeded":
                        continue
                    jobs.append(job)
            except ModuleAlreadyHasVideo:
                skipped.append(mod.id)
            except Exception:
                logger.exception("enqueue_course_videos failed module=%s", mod.id)
                failed.append(mod.id)
        return jobs, skipped, failed

    def supersede_active_jobs(
        self,
        *,
        module_id: UUID,
        source_block_id: Optional[UUID] = None,
        keep_job_id: Optional[UUID] = None,
    ) -> int:
        """Mark prior in-flight jobs failed so Generate/regenerate is not blocked by zombies."""
        q = self.db.query(HatchModuleVideoJob).filter(
            HatchModuleVideoJob.module_id == module_id,
            HatchModuleVideoJob.status.in_(list(ACTIVE_STATUSES)),
        )
        if source_block_id is not None:
            q = q.filter(HatchModuleVideoJob.source_block_id == source_block_id)
        if keep_job_id is not None:
            q = q.filter(HatchModuleVideoJob.id != keep_job_id)
        rows = q.all()
        for job in rows:
            job.status = "failed"
            job.step_label = "Superseded"
            job.error_detail = "Superseded by a newer generate/regenerate request"
            job.progress_pct = job.progress_pct or 0
        if rows:
            self.db.commit()
            logger.info(
                "Superseded %s active course-video job(s) for module=%s source=%s",
                len(rows),
                module_id,
                source_block_id,
            )
        return len(rows)

    def _enqueue(self, job: HatchModuleVideoJob) -> bool:
        """
        Publish job to SQS when configured.

        Returns True when the message was sent (or intentionally skipped for local
        DEBUG so FastAPI BackgroundTasks owns the run). Returns False when the
        caller must run the job in-process.
        """
        queue_url = (getattr(settings, "COURSE_VIDEO_SQS_QUEUE_URL", None) or "").strip()
        frontend = (getattr(settings, "FRONTEND_URL", None) or "").lower()
        # Local DEBUG: leave jobs for FastAPI BackgroundTasks so Generate works
        # without an AWS worker. Prod still uses SQS (+ delayed API fallback).
        if getattr(settings, "DEBUG", False) and (
            "localhost" in frontend or "127.0.0.1" in frontend
        ):
            logger.info(
                "DEBUG local — course video job %s will run in-process (skip SQS)",
                job.id,
            )
            return False
        if queue_url:
            try:
                import boto3
                from botocore.config import Config

                client = boto3.client(
                    "sqs",
                    region_name=_sqs_region(queue_url, getattr(settings, "AWS_REGION", None)),
                    config=Config(
                        connect_timeout=3,
                        read_timeout=8,
                        retries={"max_attempts": 2, "mode": "standard"},
                    ),
                )
                client.send_message(
                    QueueUrl=queue_url,
                    MessageBody=json.dumps({"job_id": str(job.id)}),
                )
                logger.info("Enqueued course video job %s to SQS", job.id)
                return True
            except Exception:
                logger.exception("SQS enqueue failed for %s — caller should run in-process", job.id)
                return False
        logger.info("Course video job %s ready for in-process BackgroundTasks", job.id)
        return False
