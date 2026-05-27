"""SQS retry / DLQ helpers for the intelligence worker."""

from __future__ import annotations

import json
import os
from typing import Any, Dict, Optional

from workplace_intel.logging_config import get_logger

logger = get_logger(__name__)


def sqs_receive_count(message: Dict[str, Any]) -> int:
    raw = (message.get("Attributes") or {}).get("ApproximateReceiveCount", "1")
    try:
        return max(1, int(raw))
    except (TypeError, ValueError):
        return 1


def max_receive_count() -> int:
    return max(1, int(os.environ.get("WORKPLACE_INTELLIGENCE_MAX_RECEIVE_COUNT", "5")))


def intelligence_dlq_url() -> str:
    return (os.environ.get("WORKPLACE_INTELLIGENCE_DLQ_QUEUE_URL") or "").strip()


def should_abandon_message(*, receive_count: int) -> bool:
    return receive_count >= max_receive_count()


def send_to_dlq(client: Any, *, body: str, message_id: Optional[str] = None) -> bool:
    url = intelligence_dlq_url()
    if not url:
        return False
    payload: Dict[str, Any] = {"body": body}
    if message_id:
        payload["source_message_id"] = message_id
    try:
        client.send_message(QueueUrl=url, MessageBody=json.dumps(payload))
        logger.warning("intelligence_message_sent_to_dlq")
        return True
    except Exception:
        logger.exception("intelligence_dlq_send_failed")
        return False


def backoff_visibility_timeout(*, receive_count: int, base: int = 120, cap: int = 900) -> int:
    return min(cap, base * (2 ** max(0, receive_count - 1)))
