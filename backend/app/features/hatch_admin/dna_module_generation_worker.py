"""
Process SQS messages for DNA → Hatch module generation.

Run as a separate process (one or more workers). Use a single-threaded loop per process
to match a low OpenAI RPM budget (e.g. 3 processes ≈ 3 concurrent OpenAI calls max).
"""

from __future__ import annotations

import asyncio
import json
import logging
import sys
from datetime import datetime, timezone
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.features.hatch_admin.dna_course_generator import OpenAIRateLimitError
from app.features.hatch_admin.dna_module_generation_pipeline import (
    execute_dna_course_module_generation,
)
from app.features.hatch_admin.dna_module_generation_sqs import sqs_dna_generation_enabled
from app.models.hatch_module_generation_job import HatchModuleGenerationJob

logger = logging.getLogger(__name__)


def _touch_job(job_id: UUID, **fields) -> None:
    """Update job row."""
    with get_db_session() as db:
        job = (
            db.query(HatchModuleGenerationJob)
            .filter(HatchModuleGenerationJob.id == job_id)
            .first()
        )
        if not job:
            return
        job.updated_at = datetime.now(timezone.utc)
        for k, v in fields.items():
            setattr(job, k, v)


def fail_job(job_id: UUID, message: str) -> None:
    _touch_job(job_id, status="failed", error_detail=(message or "Unknown error")[:8000])


def succeed_job(job_id: UUID, course_id: UUID, modules_count: int) -> None:
    _touch_job(
        job_id,
        status="succeeded",
        result_course_id=course_id,
        modules_count=modules_count,
        error_detail=None,
    )


def process_dna_generation_payload(payload: dict) -> None:
    job_id = UUID(payload["job_id"])
    org_id = UUID(payload["organization_id"])
    user_id = UUID(payload["initiated_by_id"])

    with get_db_session() as db:
        job = (
            db.query(HatchModuleGenerationJob)
            .filter(HatchModuleGenerationJob.id == job_id)
            .first()
        )
        if not job:
            logger.warning("Job not found in DB, skipping: %s", job_id)
            return
        if job.status != "queued":
            logger.info("Job %s already in state %s, skipping", job_id, job.status)
            return
        job.status = "processing"
        job.updated_at = datetime.now(timezone.utc)

    try:
        logger.info(
            "DNA module generation worker: running pipeline job_id=%s org_id=%s",
            job_id,
            org_id,
        )
        result = asyncio.run(execute_dna_course_module_generation(org_id, user_id))
        logger.info(
            "DNA module generation worker: pipeline finished job_id=%s course_id=%s module_count=%s",
            job_id,
            result.get("course_id"),
            result.get("count"),
        )
    except ValueError as e:
        fail_job(job_id, str(e))
        return
    except OpenAIRateLimitError as e:
        fail_job(job_id, f"OpenAI rate limit: {e}")
        return
    except Exception as e:
        logger.exception("DNA module generation job failed: %s", job_id)
        fail_job(job_id, str(e))
        return

    cid = UUID(str(result["course_id"]))
    succeed_job(job_id, cid, int(result.get("count") or 0))


def poll_and_process_once() -> bool:
    """
    Long-poll once. Returns True if a message was received (processed or skipped).
    """
    import boto3

    queue_url = (settings.DNA_MODULE_GENERATION_SQS_QUEUE_URL or "").strip()
    if not queue_url:
        logger.error("DNA_MODULE_GENERATION_SQS_QUEUE_URL not set — worker exiting")
        sys.exit(1)

    region = (settings.AWS_REGION or "us-east-1").strip()
    client_kwargs = {"region_name": region}
    if settings.AWS_ACCESS_KEY_ID and settings.AWS_SECRET_ACCESS_KEY:
        client_kwargs["aws_access_key_id"] = settings.AWS_ACCESS_KEY_ID
        client_kwargs["aws_secret_access_key"] = settings.AWS_SECRET_ACCESS_KEY
        if settings.AWS_SESSION_TOKEN:
            client_kwargs["aws_session_token"] = settings.AWS_SESSION_TOKEN
    client = boto3.client("sqs", **client_kwargs)
    resp = client.receive_message(
        QueueUrl=queue_url,
        MaxNumberOfMessages=1,
        WaitTimeSeconds=20,
        VisibilityTimeout=max(300, settings.DNA_MODULE_GENERATION_VISIBILITY_TIMEOUT_SECONDS),
        AttributeNames=["ApproximateReceiveCount"],
    )
    messages = resp.get("Messages") or []
    if not messages:
        return False
    msg = messages[0]
    body = msg.get("Body") or "{}"
    receipt_handle = msg["ReceiptHandle"]
    try:
        payload = json.loads(body)
        process_dna_generation_payload(payload)
    except Exception:
        logger.exception("Failed to process message body=%s", body[:500])
    finally:
        try:
            client.delete_message(QueueUrl=queue_url, ReceiptHandle=receipt_handle)
        except Exception as e:
            logger.warning("delete_message failed: %s", e)
    return True


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    if not sqs_dna_generation_enabled():
        logger.error(
            "SQS DNA generation disabled (unset DNA_MODULE_GENERATION_SQS_QUEUE_URL). Abort."
        )
        sys.exit(1)
    logger.info(
        "DNA module generation worker starting (queue load-leveling). "
        "Run multiple processes only if OpenAI/account limits allow higher concurrency."
    )
    while True:
        poll_and_process_once()


if __name__ == "__main__":
    main()
