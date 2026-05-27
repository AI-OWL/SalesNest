"""SQS worker for workplace ingestion jobs."""

from __future__ import annotations

import asyncio
import json
import logging
from uuid import UUID

from app.config import settings

from app.features.workplace.persistence.data import WorkplaceData
from app.features.workplace.services.engine import WorkplaceEngine
from app.features.workplace.sqs_utils import (
    backoff_visibility_timeout,
    send_to_dlq,
    should_abandon_message,
    sqs_receive_count,
)

logger = logging.getLogger(__name__)


def _queue_url() -> str:
    return (settings.WORKPLACE_INGESTION_SQS_QUEUE_URL or "").strip()


async def _process_message(body: dict, *, sqs_receive_count: int) -> None:
    engine = WorkplaceEngine()
    job_id = UUID(str(body["job_id"]))
    org_id = UUID(str(body["organization_id"]))
    await engine.run_sync_job(
        job_id=job_id,
        organization_id=org_id,
        sqs_receive_count=sqs_receive_count,
    )


async def _abandon_ingestion_message(
    body: dict,
    *,
    sqs_receive_count: int,
    error: str,
) -> None:
    """Mark job failed after max SQS redeliveries."""
    data = WorkplaceData()
    job_id = UUID(str(body["job_id"]))
    org_id = UUID(str(body["organization_id"]))
    await data.sync_ingestion_sqs_attempt(job_id=job_id, sqs_receive_count=sqs_receive_count)
    job = await data.get_ingestion_job(job_id=job_id, organization_id=org_id)
    detail = f"Abandoned after {sqs_receive_count} SQS deliveries: {error[:4000]}"
    await data.set_ingestion_job_state(
        job_id=job_id,
        status="failed",
        retries_count=sqs_receive_count,
        error_detail=detail,
        events_created=int(job.events_created) if job else 0,
        events_updated=int(job.events_updated) if job else 0,
    )


def main() -> int:
    q = _queue_url()
    if not q:
        logger.error("WORKPLACE_INGESTION_SQS_QUEUE_URL is not configured")
        return 2
    import boto3

    max_receive = max(1, int(settings.WORKPLACE_INGESTION_MAX_RECEIVE_COUNT))
    client = boto3.client("sqs", region_name=(settings.AWS_REGION or "us-east-1"))
    visibility = max(120, int(settings.WORKPLACE_INGESTION_VISIBILITY_TIMEOUT_SECONDS))
    logger.info(
        "Starting workplace ingestion worker queue=%s max_receive=%s",
        q,
        max_receive,
    )
    while True:
        resp = client.receive_message(
            QueueUrl=q,
            MaxNumberOfMessages=1,
            WaitTimeSeconds=20,
            VisibilityTimeout=visibility,
            AttributeNames=["ApproximateReceiveCount"],
        )
        messages = resp.get("Messages") or []
        if not messages:
            continue
        for msg in messages:
            receipt = msg.get("ReceiptHandle")
            body_str = msg.get("Body") or "{}"
            receive_count = sqs_receive_count(msg)
            try:
                payload = json.loads(body_str)
                asyncio.run(_process_message(payload, sqs_receive_count=receive_count))
                client.delete_message(QueueUrl=q, ReceiptHandle=receipt)
                logger.info(
                    "ingestion_message_deleted",
                    job_id=payload.get("job_id"),
                    receive_count=receive_count,
                )
            except Exception as exc:
                logger.exception(
                    "ingestion_message_failed receive_count=%s job_id=%s",
                    receive_count,
                    body_str[:120],
                )
                if should_abandon_message(receive_count=receive_count, max_receive=max_receive):
                    try:
                        payload = json.loads(body_str)
                        asyncio.run(
                            _abandon_ingestion_message(
                                payload,
                                sqs_receive_count=receive_count,
                                error=str(exc),
                            )
                        )
                    except Exception:
                        logger.exception("ingestion_abandon_handler_failed")
                    send_to_dlq(
                        client,
                        dlq_url=settings.WORKPLACE_INGESTION_DLQ_QUEUE_URL,
                        body=body_str,
                        source_message_id=msg.get("MessageId"),
                    )
                    client.delete_message(QueueUrl=q, ReceiptHandle=receipt)
                    logger.error(
                        "ingestion_message_abandoned",
                        receive_count=receive_count,
                        max_receive=max_receive,
                    )
                else:
                    retry_in = backoff_visibility_timeout(receive_count=receive_count)
                    client.change_message_visibility(
                        QueueUrl=q,
                        ReceiptHandle=receipt,
                        VisibilityTimeout=retry_in,
                    )
                    logger.warning(
                        "ingestion_message_left_for_retry",
                        receive_count=receive_count,
                        next_visibility_seconds=retry_in,
                    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
