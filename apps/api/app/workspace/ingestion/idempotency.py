"""O(1) dedupe keys for ingest events."""

import hashlib


def ingest_event_key(provider: str, external_id: str) -> str:
    raw = f"{provider}:{external_id}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
