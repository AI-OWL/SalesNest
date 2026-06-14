"""
Bridge between workspace OAuth completion and LangGraph auth orchestration.

Invoked after a successful OAuth callback to validate tokens, refresh if needed,
and prepare MCP context before the ingestion layer runs.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.bootstrap_paths import ensure_app_paths

logger = logging.getLogger(__name__)


class WorkspaceAuthOrchestrator:
    async def run_post_connect(
        self,
        *,
        organization_id: UUID,
        provider: str,
        connection_id: UUID,
        mcp_server_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        ensure_app_paths()
        try:
            from graph_auth import compile_workspace_auth_graph
        except ImportError:
            logger.warning("ai-orchestrator not on path — skipping LangGraph auth")
            return {"auth_status": "skipped", "reason": "orchestrator_unavailable"}

        graph = compile_workspace_auth_graph()
        if graph is None:
            return {"auth_status": "skipped", "reason": "langgraph_unavailable"}

        initial_state = {
            "organization_id": str(organization_id),
            "provider": provider,
            "connection_id": str(connection_id),
            "mcp_server_id": mcp_server_id or f"mcp-{provider}",
            "errors": [],
        }
        result = await graph.ainvoke(initial_state)
        logger.info(
            "workspace auth orchestration org=%s provider=%s status=%s",
            organization_id,
            provider,
            result.get("auth_status"),
        )
        return result
