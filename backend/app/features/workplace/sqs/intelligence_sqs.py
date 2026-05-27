"""SQS enqueue for workplace intelligence (Phase 2)."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from app.config import settings


def intelligence_sqs_enabled() -> bool:
    return bool((settings.WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL or "").strip())


def enqueue_intelligence_job(
    *,
    run_id: UUID,
    organization_id: UUID,
    ingestion_job_id: UUID,
    time_window_start: Optional[datetime] = None,
    time_window_end: Optional[datetime] = None,
) -> None:
    import boto3

    queue_url = (settings.WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL or "").strip()
    if not queue_url:
        raise RuntimeError("WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL is not set")

    now = datetime.now(timezone.utc)
    start = time_window_start or now
    end = time_window_end or now
    body: Dict[str, Any] = {
        "run_id": str(run_id),
        "org_id": str(organization_id),
        "organization_id": str(organization_id),
        "job_id": str(ingestion_job_id),
        "ingestion_job_id": str(ingestion_job_id),
        "time_window_start": start.isoformat(),
        "time_window_end": end.isoformat(),
    }
    # Compact relative token when window matches common ingestion default (~30d → emit explicit ISO only)
    delta = end - start
    if timedelta(hours=23) <= delta <= timedelta(hours=25):
        body["time_window"] = "last_24h"
    elif timedelta(days=6) <= delta <= timedelta(days=8):
        body["time_window"] = "last_7d"
    elif timedelta(days=29) <= delta <= timedelta(days=31):
        body["time_window"] = "last_30d"
    client = boto3.client("sqs", region_name=(settings.AWS_REGION or "us-east-1"))
    client.send_message(QueueUrl=queue_url, MessageBody=json.dumps(body))
