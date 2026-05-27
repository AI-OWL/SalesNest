"""SQS worker for workplace ingestion jobs."""

from __future__ import annotations

import asyncio
import json
import logging
from uuid import UUID

from app.config import settings

from app.features.workplace.services.engine import WorkplaceEngine

logger = logging.getLogger(__name__)


def _queue_url() -> str:
    return (settings.WORKPLACE_INGESTION_SQS_QUEUE_URL or "").strip()


async def _process_message(body: dict) -> None:
    engine = WorkplaceEngine()
    job_id = UUID(str(body["job_id"]))
    org_id = UUID(str(body["organization_id"]))
    await engine.run_sync_job(job_id=job_id, organization_id=org_id)


def main() -> int:
    q = _queue_url()
    if not q:
        logger.error("WORKPLACE_INGESTION_SQS_QUEUE_URL is not configured")
        return 2
    import boto3

    client = boto3.client("sqs", region_name=(settings.AWS_REGION or "us-east-1"))
    logger.info("Starting workplace ingestion worker queue=%s", q)
    while True:
        resp = client.receive_message(
            QueueUrl=q,
            MaxNumberOfMessages=1,
            WaitTimeSeconds=20,
            VisibilityTimeout=max(120, int(settings.WORKPLACE_INGESTION_VISIBILITY_TIMEOUT_SECONDS)),
        )
        messages = resp.get("Messages") or []
        if not messages:
            continue
        for msg in messages:
            receipt = msg.get("ReceiptHandle")
            body_str = msg.get("Body") or "{}"
            try:
                payload = json.loads(body_str)
                asyncio.run(_process_message(payload))
                client.delete_message(QueueUrl=q, ReceiptHandle=receipt)
            except Exception:
                logger.exception("Failed to process workplace ingestion message")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

