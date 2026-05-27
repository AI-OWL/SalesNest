"""Combine specialist outputs into one signal bundle."""

from __future__ import annotations

from typing import Any, Dict

from workplace_intel.agents.nodes._helpers import context_event_count
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger

logger = get_logger(__name__)


async def merge_signals_node(state: IntelligenceState) -> Dict[str, Any]:
    merged = {
        "patterns": state.get("patterns") or {},
        "mistakes": state.get("mistakes") or {},
        "problems": state.get("problems") or {},
        "triage": state.get("triage") or {},
        "event_count": context_event_count(state.get("context_pack") or {}),
    }
    logger.info(
        "merge_signals_complete",
        pattern_clusters=len((merged["patterns"].get("clusters") or [])),
        mistakes=len((merged["mistakes"].get("items") or [])),
        problems=len((merged["problems"].get("items") or [])),
    )
    return {"merged_signals": merged}
