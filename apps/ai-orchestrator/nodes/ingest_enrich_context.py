"""LangGraph node: context enrichment — pull history so the LLM is aware."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


async def enrich_context(state: dict[str, Any]) -> dict[str, Any]:
    org_id = state.get("organization_id")
    connection_id = state.get("connection_id")
    provider = state.get("provider")
    payloads = state.get("structured_payloads") or []

    from app.features.workspace.data import WorkspaceData

    data = WorkspaceData()
    history = []
    if org_id and connection_id:
        recent = data.list_recent_ingest_events(
            organization_id=UUID(str(org_id)),
            connection_id=UUID(str(connection_id)),
            limit=25,
        )
        for ev in recent:
            history.append(
                {
                    "provider": ev.get("provider"),
                    "event_type": ev.get("event_type"),
                    "snippet": ev.get("snippet"),
                    "occurred_at": ev.get("occurred_at"),
                }
            )

    context_chunks = []
    for p in payloads[:10]:
        context_chunks.append(
            {
                "source": provider,
                "title": p.get("title") or p.get("summary"),
                "summary": p.get("summary"),
                "related_history_count": len(history),
                "history_preview": history[:5],
            }
        )

    return {
        **state,
        "enrichment": {
            "history_events": len(history),
            "context_chunks": context_chunks,
            "mcp_sources": [provider] if provider else [],
        },
        "context_chunks": context_chunks,
    }
