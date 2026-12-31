"""O(1) dedupe keys for ingest events."""

import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Optional


def ingest_event_key(provider: str, external_id: str) -> str:
    raw = f"{provider}:{external_id}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


# Records that get edited in place. Messages are immutable, so only new ones count.
_MUTABLE_PREFIXES = ("crm.", "drive.file", "calendar.")
_VOLATILE_KEYS = ("structured", "next_cursor", "next_offset", "next_page_token", "next_skip")


def _utc(at: Optional[datetime]) -> Optional[datetime]:
    return at if at is None or at.tzinfo else at.replace(tzinfo=timezone.utc)


def _content(snippet: Optional[str], payload: Optional[dict]) -> str:
    stable = {k: v for k, v in (payload or {}).items() if k not in _VOLATILE_KEYS}
    return json.dumps([snippet or "", stable], sort_keys=True, default=str)


def event_changed(stored: Any, event: Any) -> bool:
    """True when an already-ingested record was edited in the source tool."""
    if not str(event.event_type).startswith(_MUTABLE_PREFIXES):
        return False
    if _content(stored.snippet, stored.payload) != _content(event.snippet, event.payload):
        return True
    # CRM connectors stamp occurred_at with "now", so only trust it elsewhere.
    if str(event.event_type).startswith("crm."):
        return False
    return _utc(stored.occurred_at) != _utc(event.occurred_at)
