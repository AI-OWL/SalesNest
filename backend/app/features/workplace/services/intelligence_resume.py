"""Forward admin HITL decisions to the ai-orchestrator resume API."""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from uuid import UUID

import httpx

from app.config import settings

from app.features.workplace.persistence.intelligence_data import WorkplaceIntelligenceData

_data = WorkplaceIntelligenceData()

_REVIEW_STATUSES = frozenset({"awaiting_review", "pending_review"})


async def resume_intelligence_thread(
    *,
    organization_id: UUID,
    thread_id: str,
    admin_decision: str,
    modified_curriculum_drafts: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    run = await _data.get_run_by_thread_id(
        organization_id=organization_id,
        langgraph_thread_id=thread_id,
    )
    if not run:
        raise ValueError("Intelligence run not found for this thread_id")
    if run.status not in _REVIEW_STATUSES:
        raise ValueError(f"Run is not pending review (status={run.status})")

    base = (settings.AI_ORCHESTRATOR_URL or "").strip().rstrip("/")
    if not base:
        raise RuntimeError("AI_ORCHESTRATOR_URL is not configured on the backend")

    resume_payload: Dict[str, Any] = {"admin_decision": admin_decision}
    if modified_curriculum_drafts is not None:
        resume_payload["modified_curriculum_drafts"] = modified_curriculum_drafts

    body = {
        "thread_id": thread_id,
        "run_id": str(run.id),
        "organization_id": str(organization_id),
        "resume": resume_payload,
    }

    async with httpx.AsyncClient(timeout=300.0) as client:
        response = await client.post(f"{base}/resume", json=body)
        if response.status_code >= 400:
            detail = response.text[:500]
            raise RuntimeError(f"Orchestrator resume failed ({response.status_code}): {detail}")
        return response.json()
