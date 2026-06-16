"""
PII masking for workspace ingest events — applied before persistence.

Masks emails, phone numbers, and SSN-like patterns in snippets and payloads.
"""

from __future__ import annotations

import re
from typing import Any, Dict, Optional

from app.workspace.contracts import IngestEventV1

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b")
_PHONE_RE = re.compile(r"\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b")
_SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")


def mask_text(value: Optional[str]) -> Optional[str]:
    if not value:
        return value
    masked = _EMAIL_RE.sub("[email_redacted]", value)
    masked = _PHONE_RE.sub("[phone_redacted]", masked)
    masked = _SSN_RE.sub("[ssn_redacted]", masked)
    return masked


def mask_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    result: Dict[str, Any] = {}
    for key, value in payload.items():
        if isinstance(value, str):
            result[key] = mask_text(value)
        elif isinstance(value, dict):
            result[key] = mask_payload(value)
        elif isinstance(value, list):
            result[key] = [
                (
                    mask_payload(item)
                    if isinstance(item, dict)
                    else mask_text(item) if isinstance(item, str) else item
                )
                for item in value
            ]
        else:
            result[key] = value
    return result


def mask_ingest_event(event: IngestEventV1) -> IngestEventV1:
    return IngestEventV1(
        provider=event.provider,
        external_id=event.external_id,
        event_type=event.event_type,
        occurred_at=event.occurred_at,
        actor_email=mask_text(event.actor_email),
        snippet=mask_text(event.snippet),
        payload=mask_payload(event.payload or {}),
    )
