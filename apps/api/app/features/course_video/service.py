"""Job CRUD + enqueue for course video pipeline."""

from __future__ import annotations

import json
import logging
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.config import settings
from app.models.hatch_module_video_job import HatchModuleVideoJob
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)

ACTIVE_STATUSES = {
    "queued",
    "scripting",
    "narrating",
    "captioning",
    "composing",
    "rendering",
    "uploading",
}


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

    def list_jobs_for_module(self, module_id: UUID, org_id: UUID, limit: int = 20) -> list[HatchModuleVideoJob]:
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

    def create_job(
        self,
        *,
        org_id: UUID,
        module_id: UUID,
        initiated_by_id: Optional[UUID],
        force: bool = False,
    ) -> HatchModuleVideoJob:
        module = self.db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not module:
            raise ValueError("Module not found")

        if not force:
            active = (
                self.db.query(HatchModuleVideoJob)
                .filter(
                    HatchModuleVideoJob.module_id == module_id,
                    HatchModuleVideoJob.status.in_(list(ACTIVE_STATUSES)),
                )
                .first()
            )
            if active:
                return active

        job = HatchModuleVideoJob(
            organization_id=org_id,
            course_id=module.course_id,
            module_id=module_id,
            initiated_by_id=initiated_by_id,
            status="queued",
            step_label="Queued",
            progress_pct=0,
        )
        self.db.add(job)
        self.db.commit()
        self.db.refresh(job)
        self._enqueue(job)
        return job

    def _enqueue(self, job: HatchModuleVideoJob) -> None:
        queue_url = (getattr(settings, "COURSE_VIDEO_SQS_QUEUE_URL", None) or "").strip()
        if queue_url:
            try:
                import boto3

                client = boto3.client("sqs", region_name=(settings.AWS_REGION or "us-east-1").strip())
                client.send_message(
                    QueueUrl=queue_url,
                    MessageBody=json.dumps({"job_id": str(job.id)}),
                )
                logger.info("Enqueued course video job %s to SQS", job.id)
                return
            except Exception:
                logger.exception("SQS enqueue failed for %s — caller should run in-process", job.id)
        # Caller uses BackgroundTasks when no SQS
        logger.info("Course video job %s ready for in-process BackgroundTasks", job.id)
