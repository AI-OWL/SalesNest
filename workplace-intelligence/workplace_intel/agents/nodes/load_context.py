"""Validate context pack is present before analysis."""

from __future__ import annotations

from typing import Any, Dict

from workplace_intel.agents.nodes._helpers import context_event_count
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger

logger = get_logger(__name__)


async def load_context_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack")
    if not context_pack:
        logger.error("load_context_missing_pack", run_id=state.get("run_id"))
        return {"errors": ["context_pack missing from invocation input"]}
    count = context_event_count(context_pack)
    logger.info("load_context_ok", event_count=count, run_id=state.get("run_id"))
    return {}
