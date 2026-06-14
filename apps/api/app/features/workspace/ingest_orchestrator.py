"""
Bridge between workspace ingestion and LangGraph multi-agent analysis.

After sync completes, structured payloads are queued and analyzed in parallel:
  enrich_context + analyze_content → is_issue? → HITL pause or end.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.bootstrap_paths import ensure_app_paths

logger = logging.getLogger(__name__)


class WorkspaceIngestOrchestrator:
    async def run_post_sync(
        self,
        *,
        organization_id: UUID,
        connection_id: UUID,
        provider: str,
        sync_run_id: UUID,
        events_ingested: int,
    ) -> Dict[str, Any]:
        ensure_app_paths()
        try:
            from graph_ingest import compile_workspace_ingest_graph
        except ImportError:
            logger.warning("ai-orchestrator not on path — skipping ingest graph")
            return {"ingest_status": "skipped", "reason": "orchestrator_unavailable"}

        graph = compile_workspace_ingest_graph()
        if graph is None:
            return {"ingest_status": "skipped", "reason": "langgraph_unavailable"}

        initial_state = {
            "organization_id": str(organization_id),
            "connection_id": str(connection_id),
            "provider": provider,
            "sync_run_id": str(sync_run_id),
            "events_ingested": events_ingested,
            "structured_payloads": [],
            "context_chunks": [],
            "analysis": {},
            "enrichment": {},
            "errors": [],
        }
        result = await graph.ainvoke(initial_state)
        logger.info(
            "workspace ingest orchestration org=%s provider=%s status=%s issue=%s",
            organization_id,
            provider,
            result.get("ingest_status"),
            result.get("has_issue"),
        )
        return result
