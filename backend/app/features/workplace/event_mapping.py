"""Map workplace event rows to API DTOs with content policy."""

from __future__ import annotations

from typing import Any, Dict

from app.features.workplace.dto import WorkplaceEventResponse


def event_to_response(row: Any, *, include_raw_body: bool = False) -> WorkplaceEventResponse:
    """Default: expose redacted content only (agent-safe)."""
    body_redacted = row.body_redacted
    body_text = row.body_text if include_raw_body else None
    content = body_redacted if body_redacted is not None else (row.body_text if include_raw_body else None)
    return WorkplaceEventResponse(
        id=row.id,
        organization_id=row.organization_id,
        connection_id=row.connection_id,
        provider=row.provider,
        external_id=row.external_id,
        thread_id=row.thread_id,
        channel_id=row.channel_id,
        channel_name=row.channel_name,
        author_external_id=row.author_external_id,
        author_email=row.author_email,
        author_display_name=row.author_display_name,
        event_type=row.event_type,
        occurred_at=row.occurred_at,
        body_text=body_text,
        body_redacted=body_redacted,
        content=content,
        metadata_json=dict(row.metadata_json or {}),
        ingested_at=row.ingested_at,
    )
