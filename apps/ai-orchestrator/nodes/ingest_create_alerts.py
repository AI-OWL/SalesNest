"""LangGraph node: persist coaching alerts for admin HITL review."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


async def create_alerts(state: dict[str, Any]) -> dict[str, Any]:
    org_id = state.get("organization_id")
    if not org_id:
        return {
            **state,
            "ingest_status": "hitl_failed",
            "errors": (state.get("errors") or []) + ["missing organization_id"],
        }

    from app.workspace.coaching.alert_repository import CoachingAlertRepository
    from app.workspace.coaching.contracts import PatternClusterV1

    repo = CoachingAlertRepository()
    created_ids = []
    sync_run_id = UUID(str(state["sync_run_id"])) if state.get("sync_run_id") else None
    connection_id = UUID(str(state["connection_id"])) if state.get("connection_id") else None

    for raw in state.get("attention_clusters") or []:
        cluster = PatternClusterV1.model_validate(raw)
        alert = repo.create_from_cluster(
            organization_id=UUID(str(org_id)),
            cluster=cluster,
            sync_run_id=sync_run_id,
            connection_id=connection_id,
        )
        if alert.id:
            created_ids.append(alert.id)

    analysis = state.get("analysis") or {}
    if analysis.get("has_problem") and not created_ids:
        from app.features.workspace.data import WorkspaceData

        memory_key = f"workspace_hitl_{state.get('sync_run_id') or 'latest'}"
        WorkspaceData().upsert_agent_memory(
            organization_id=UUID(str(org_id)),
            memory_kind="short",
            memory_key=memory_key,
            content={
                "status": "pending_admin_review",
                "type": "compliance",
                "issues": analysis.get("issues") or [],
                "severity": analysis.get("severity"),
                "notify_role": "admin",
            },
        )

    logger.info(
        "Coaching alerts created org=%s count=%s",
        org_id,
        len(created_ids),
    )
    return {
        **state,
        "ingest_status": "hitl_pending",
        "alert_ids": created_ids,
        "admin_notification": {
            "role": "admin",
            "message": "Review coaching signals and generate training where needed.",
            "alert_count": len(created_ids),
        },
    }
