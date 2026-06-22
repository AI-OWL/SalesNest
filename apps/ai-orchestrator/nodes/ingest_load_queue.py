"""LangGraph node: load structured payloads from the ingestion queue."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


async def load_queue(state: dict[str, Any]) -> dict[str, Any]:
    org_id = state.get("organization_id")
    connection_id = state.get("connection_id")
    sync_run_id = state.get("sync_run_id")
    if not org_id or not connection_id:
        return {
            **state,
            "ingest_status": "failed",
            "errors": (state.get("errors") or []) + ["missing organization_id or connection_id"],
        }

    from app.features.workspace.data import WorkspaceData

    data = WorkspaceData()
    events = data.list_recent_ingest_events(
        organization_id=UUID(str(org_id)),
        connection_id=UUID(str(connection_id)),
        sync_run_id=UUID(str(sync_run_id)) if sync_run_id else None,
        limit=int(state.get("events_ingested") or 50),
    )
    payloads = []
    for ev in events:
        structured = (ev.get("payload") or {}).get("structured")
        if structured:
            payloads.append(structured)
        else:
            payloads.append(
                {
                    "schema_version": "v1",
                    "provider": ev.get("provider"),
                    "external_id": ev.get("external_id"),
                    "event_type": ev.get("event_type"),
                    "source_app": ev.get("provider"),
                    "summary": ev.get("snippet"),
                    "content": {"snippet": ev.get("snippet")},
                    "metadata": {"event_id": ev.get("id")},
                }
            )

    return {
        **state,
        "structured_payloads": payloads,
        "queue_size": len(payloads),
        "ingest_status": "queued" if payloads else "empty",
    }
