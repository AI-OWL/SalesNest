"""LangGraph node: human-in-the-loop pause — notify admin for course correction."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


async def hitl_pause(state: dict[str, Any]) -> dict[str, Any]:
    org_id = state.get("organization_id")
    sync_run_id = state.get("sync_run_id")
    provider = state.get("provider")
    analysis = state.get("analysis") or {}

    if not org_id:
        return {
            **state,
            "ingest_status": "hitl_failed",
            "errors": (state.get("errors") or []) + ["missing organization_id for HITL"],
        }

    from app.features.workspace.data import WorkspaceData

    memory_key = f"workspace_hitl_{sync_run_id or 'latest'}"
    data = WorkspaceData()
    data.upsert_agent_memory(
        organization_id=UUID(str(org_id)),
        memory_kind="short",
        memory_key=memory_key,
        content={
            "status": "pending_admin_review",
            "provider": provider,
            "sync_run_id": sync_run_id,
            "issues": analysis.get("issues") or [],
            "severity": analysis.get("severity"),
            "notify_role": "admin",
            "action_required": "correct_course_and_assign",
            "merged_summary": state.get("merged_summary") or {},
        },
    )

    logger.info(
        "HITL pause org=%s provider=%s issues=%s",
        org_id,
        provider,
        analysis.get("issue_count", 0),
    )
    return {
        **state,
        "ingest_status": "hitl_pending",
        "hitl_memory_key": memory_key,
        "admin_notification": {
            "role": "admin",
            "message": "Review flagged workspace content and assign corrective action.",
            "provider": provider,
        },
    }
