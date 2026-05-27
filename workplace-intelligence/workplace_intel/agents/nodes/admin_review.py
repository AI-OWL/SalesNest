"""Human-in-the-loop gate — graph pauses until admin resumes."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from langgraph.types import interrupt

from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger

logger = get_logger(__name__)


async def admin_review_node(state: IntelligenceState) -> Dict[str, Any]:
    command_payload = interrupt(
        {
            "message": "Awaiting admin approval for generated curriculum proposals",
            "status": "pending_review",
            "proposals": state.get("curriculum") or [],
            "merged_signals": state.get("merged_signals") or {},
            "practice_links": state.get("practice_links") or {},
            "quality_report": state.get("quality_report") or {},
        }
    )
    decision = "discard"
    curriculum_override: Optional[List[Dict[str, Any]]] = None
    if isinstance(command_payload, dict):
        decision = str(
            command_payload.get("admin_decision")
            or command_payload.get("decision")
            or command_payload.get("action")
            or "discard"
        )
        curriculum_override = command_payload.get("modified_curriculum_drafts")
    elif isinstance(command_payload, str):
        decision = command_payload
    logger.info(
        "admin_review_resumed",
        decision=decision,
        has_modified_drafts=bool(curriculum_override),
    )
    out: Dict[str, Any] = {"admin_decision": decision}
    if curriculum_override is not None:
        out["curriculum"] = curriculum_override
    return out


def route_after_admin(state: IntelligenceState) -> Literal["persist", "discard"]:
    decision = (state.get("admin_decision") or "").lower()
    if decision in ("approve", "approved", "accept", "persist", "modify"):
        return "persist"
    if decision in ("rejected", "reject", "discard", "delete", "deleted"):
        return "discard"
    return "discard"
