"""
AWS SQS integration for async DNA → module generation (load leveling).
"""

from __future__ import annotations

import json
import logging
from typing import Any, Dict
from uuid import UUID

from app.config import settings

logger = logging.getLogger(__name__)


def sqs_dna_generation_enabled() -> bool:
    return bool((settings.DNA_MODULE_GENERATION_SQS_QUEUE_URL or "").strip())


def enqueue_dna_module_generation_message(
    job_id: UUID,
    organization_id: UUID,
    initiated_by_id: UUID,
) -> None:
    """Send a single message to the configured SQS queue. Raises on boto/API errors."""
    import boto3  # lazy: optional in dev without queue URL

    queue_url = (settings.DNA_MODULE_GENERATION_SQS_QUEUE_URL or "").strip()
    if not queue_url:
        raise RuntimeError("DNA_MODULE_GENERATION_SQS_QUEUE_URL is not set")

    body: Dict[str, Any] = {
        "job_id": str(job_id),
        "organization_id": str(organization_id),
        "initiated_by_id": str(initiated_by_id),
    }
    region = (settings.AWS_REGION or "us-east-1").strip()
    client_kwargs = {"region_name": region}
    if settings.AWS_ACCESS_KEY_ID and settings.AWS_SECRET_ACCESS_KEY:
        client_kwargs["aws_access_key_id"] = settings.AWS_ACCESS_KEY_ID
        client_kwargs["aws_secret_access_key"] = settings.AWS_SECRET_ACCESS_KEY
        if settings.AWS_SESSION_TOKEN:
            client_kwargs["aws_session_token"] = settings.AWS_SESSION_TOKEN
    client = boto3.client("sqs", **client_kwargs)
    send_kwargs = {
        "QueueUrl": queue_url,
        "MessageBody": json.dumps(body),
    }
    # FIFO queues require MessageGroupId, and usually MessageDeduplicationId unless
    # content-based deduplication is enabled on the queue.
    if queue_url.endswith(".fifo"):
        send_kwargs["MessageGroupId"] = str(organization_id)
        send_kwargs["MessageDeduplicationId"] = str(job_id)

    client.send_message(**send_kwargs)
    logger.info(
        "Enqueued DNA module generation job_id=%s org=%s", job_id, organization_id
    )
