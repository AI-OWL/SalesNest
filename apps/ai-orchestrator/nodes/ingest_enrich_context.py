"""LangGraph node: enriched context with history, DNA, CRM, and memory."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from app.workspace.coaching.enricher import CoachingContextEnricher


async def enrich_context(state: dict[str, Any]) -> dict[str, Any]:
    org_id = state.get("organization_id")
    connection_id = state.get("connection_id")
    provider = state.get("provider") or ""
    payloads = state.get("structured_payloads") or []

    if not org_id or not connection_id:
        return {**state, "enrichment": {}, "context_chunks": []}

    enricher = CoachingContextEnricher(UUID(str(org_id)), UUID(str(connection_id)))
    enrichment = enricher.enrich(payloads, provider=provider)
    return {
        **state,
        "enrichment": enrichment,
        "context_chunks": enrichment.get("context_chunks") or [],
    }
