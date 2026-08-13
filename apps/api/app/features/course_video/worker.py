"""
SQS / poll worker for course video jobs.

  python -m app.features.course_video.worker

If COURSE_VIDEO_SQS_QUEUE_URL is unset, polls DB for queued jobs (dev).
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.features.course_video.pipeline.orchestrator import run_video_job
from app.models.hatch_module_video_job import HatchModuleVideoJob

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("course_video.worker")


def _poll_sqs_once() -> list[UUID]:
    import boto3

    queue_url = (settings.COURSE_VIDEO_SQS_QUEUE_URL or "").strip()
    from botocore.config import Config

    client = boto3.client(
        "sqs",
        region_name=(settings.AWS_REGION or "us-east-2").strip(),
        config=Config(connect_timeout=5, read_timeout=15, retries={"max_attempts": 2}),
    )
    resp = client.receive_message(
        QueueUrl=queue_url,
        MaxNumberOfMessages=1,
        WaitTimeSeconds=10,
        VisibilityTimeout=int(
            getattr(settings, "COURSE_VIDEO_VISIBILITY_TIMEOUT_SECONDS", 900) or 900
        ),
    )
    ids: list[UUID] = []
    for msg in resp.get("Messages") or []:
        try:
            body = json.loads(msg["Body"])
            job_id = UUID(body["job_id"])
            ids.append(job_id)
            asyncio.run(run_video_job(job_id))
            client.delete_message(QueueUrl=queue_url, ReceiptHandle=msg["ReceiptHandle"])
        except Exception:
            logger.exception("Failed processing SQS message")
    return ids


def _poll_db_once() -> None:
    with get_db_session() as db:
        job = (
            db.query(HatchModuleVideoJob)
            .filter(HatchModuleVideoJob.status == "queued")
            .order_by(HatchModuleVideoJob.created_at.asc())
            .first()
        )
        job_id = job.id if job else None
    if job_id:
        asyncio.run(run_video_job(job_id))


def main() -> None:
    logger.info("Course video worker started")
    queue = (getattr(settings, "COURSE_VIDEO_SQS_QUEUE_URL", None) or "").strip()
    while True:
        try:
            if queue:
                _poll_sqs_once()
            else:
                _poll_db_once()
                time.sleep(3)
        except KeyboardInterrupt:
            break
        except Exception:
            logger.exception("Worker loop error")
            time.sleep(5)


if __name__ == "__main__":
    main()
