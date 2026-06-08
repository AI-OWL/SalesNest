"""
Node 1: Launches MCP client to pull contextual thread and document chunks.
"""

from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger(__name__)


async def fetch_context(state: dict[str, Any]) -> dict[str, Any]:
    """Load workspace memory chunks for the organization."""
    org_id = state.get("organization_id")
    if not org_id:
        return {**state, "errors": (state.get("errors") or []) + ["missing organization_id"]}

    from uuid import UUID

    from app.features.workspace.memory_service import AgentMemoryService

    service = AgentMemoryService()
    chunks = service.list_for_org(UUID(str(org_id)), "short", limit=20)
    logger.info("context_fetcher loaded %s chunks for org=%s", len(chunks), org_id)
    return {**state, "context_chunks": chunks}
