"""Terminal nodes — skip, persist, discard."""

from __future__ import annotations

from typing import Any, Dict

from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger

logger = get_logger(__name__)


async def persist_node(state: IntelligenceState) -> Dict[str, Any]:
    """Mark run complete; backend callback performs DNA + Hatch publish."""
    logger.info("persist_approved", run_id=state.get("run_id"))
    return {"final_status": "completed"}


async def discard_node(state: IntelligenceState) -> Dict[str, Any]:
    logger.info(
        "discard_curriculum",
        run_id=state.get("run_id"),
        decision=state.get("admin_decision"),
    )
    return {"final_status": "discarded"}


async def skip_node(state: IntelligenceState) -> Dict[str, Any]:
    logger.info(
        "triage_skip",
        run_id=state.get("run_id"),
        branch=(state.get("triage") or {}).get("branch"),
    )
    out: Dict[str, Any] = {"final_status": "skipped"}
    if state.get("refusal_message"):
        out["refusal_message"] = state.get("refusal_message")
    if state.get("verification_report"):
        out["verification_report"] = state.get("verification_report")
    return out
