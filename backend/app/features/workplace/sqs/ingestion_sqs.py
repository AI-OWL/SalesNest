"""SQS helpers for workplace ingestion jobs."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from app.config import settings


def workplace_ingestion_sqs_enabled() -> bool:
    return bool((settings.WORKPLACE_INGESTION_SQS_QUEUE_URL or "").strip())


def enqueue_workplace_ingestion_job(
    *,
    job_id: UUID,
    organization_id: UUID,
    connection_id: UUID,
    mode: str,
    days: int,
    window_start: Optional[datetime] = None,
    window_end: Optional[datetime] = None,
) -> None:
    import boto3

    queue_url = (settings.WORKPLACE_INGESTION_SQS_QUEUE_URL or "").strip()
    if not queue_url:
        raise RuntimeError("WORKPLACE_INGESTION_SQS_QUEUE_URL is not set")

    body: Dict[str, Any] = {
        "job_id": str(job_id),
        "organization_id": str(organization_id),
        "connection_id": str(connection_id),
        "mode": mode,
        "days": int(days),
        "window_start": (window_start or datetime.now(timezone.utc)).isoformat(),
        "window_end": (window_end or datetime.now(timezone.utc)).isoformat(),
    }
    client = boto3.client("sqs", region_name=(settings.AWS_REGION or "us-east-1"))
    client.send_message(QueueUrl=queue_url, MessageBody=json.dumps(body))

