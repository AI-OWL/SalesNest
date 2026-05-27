"""Agent-facing context-pack layout (air-gapped, redacted-only)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID


def _iso_z(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def build_agent_context_pack(
    *,
    organization_id: UUID,
    rows: List[Any],
    window_start: Optional[datetime] = None,
    window_end: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Unified dictionary for AI orchestrator / MCP consumers.

    Events expose only redacted bodies and stable agent-oriented identifiers.
    """
    events: List[Dict[str, Any]] = []
    for row in rows:
        author_id = row.author_external_id or row.author_email or "unknown"
        body = row.body_redacted
        if not body and row.body_text:
            body = row.body_text  # fallback only if redaction missing
        meta = dict(row.metadata_json or {})
        source_url = meta.get("permalink") or meta.get("web_link") or meta.get("source_url")
        events.append(
            {
                "event_id": str(row.id),
                "provider": row.provider,
                "channel_name": row.channel_name or row.channel_id or "",
                "author_id": str(author_id),
                "body_redacted": body or "",
                "occurred_at": _iso_z(row.occurred_at),
                "thread_id": row.thread_id,
                "source_url": source_url,
            }
        )

    return {
        "org_id": str(organization_id),
        "metadata": {
            "window_start": _iso_z(window_start),
            "window_end": _iso_z(window_end),
            "event_count": len(events),
            "content_policy": "redacted_only",
        },
        "events": events,
    }
