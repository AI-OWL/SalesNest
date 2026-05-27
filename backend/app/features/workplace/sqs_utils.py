"""Shared SQS helpers for workplace ingestion and intelligence workers."""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)


def sqs_receive_count(message: Dict[str, Any]) -> int:
    """1 on first delivery; increments when SQS redelivers after visibility timeout."""
    raw = (message.get("Attributes") or {}).get("ApproximateReceiveCount", "1")
    try:
        return max(1, int(raw))
    except (TypeError, ValueError):
        return 1


def should_abandon_message(*, receive_count: int, max_receive: int) -> bool:
    return receive_count >= max(1, max_receive)


def send_to_dlq(
    client: Any,
    *,
    dlq_url: Optional[str],
    body: str,
    source_message_id: Optional[str] = None,
) -> bool:
    """Copy failed message to DLQ. Returns True if sent."""
    if not (dlq_url or "").strip():
        return False
    payload: Dict[str, Any] = {"body": body}
    if source_message_id:
        payload["source_message_id"] = source_message_id
    try:
        client.send_message(QueueUrl=dlq_url.strip(), MessageBody=json.dumps(payload))
        logger.warning("sqs_message_sent_to_dlq", dlq_url=dlq_url)
        return True
    except Exception:
        logger.exception("sqs_dlq_send_failed")
        return False


def backoff_visibility_timeout(*, receive_count: int, base: int = 60, cap: int = 900) -> int:
    """Exponential backoff for change_message_visibility (capped)."""
    return min(cap, base * (2 ** max(0, receive_count - 1)))
