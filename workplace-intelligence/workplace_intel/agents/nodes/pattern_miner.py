"""Find recurring themes across workplace messages."""

from __future__ import annotations

from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from workplace_intel.agents.nodes._helpers import context_events_summary, llm_deterministic
from workplace_intel.agents.schemas import PatternMinerOutput
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger
from workplace_intel.prompts import PATTERN_MINER_SYSTEM

logger = get_logger(__name__)


async def pattern_miner_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack") or {}
    structured = llm_deterministic().with_structured_output(PatternMinerOutput)
    result: PatternMinerOutput = await structured.ainvoke(
        [
            SystemMessage(content=PATTERN_MINER_SYSTEM),
            HumanMessage(content=context_events_summary(context_pack)),
        ]
    )
    logger.info("pattern_miner_complete", cluster_count=len(result.clusters))
    return {"patterns": result.model_dump()}
