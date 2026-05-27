"""Link workplace themes to weak Hatch / voice practice scores."""

from __future__ import annotations

import json
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from workplace_intel.agents.nodes._helpers import llm_deterministic
from workplace_intel.agents.schemas import PracticeLinkerOutput
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger
from workplace_intel.prompts import PRACTICE_LINKER_SYSTEM

logger = get_logger(__name__)


async def practice_linker_node(state: IntelligenceState) -> Dict[str, Any]:
    merged = state.get("merged_signals") or {}
    coaching = state.get("coaching_insights") or {}
    has_coaching = bool(
        coaching.get("low_scoring_modules") or coaching.get("low_scoring_training_sessions")
    )
    if not has_coaching and not (merged.get("patterns") or {}).get("clusters"):
        logger.info("practice_linker_skip", reason="no_coaching_or_patterns")
        return {"practice_links": {"links": [], "note": "no_practice_data"}}

    structured = llm_deterministic().with_structured_output(PracticeLinkerOutput)
    result: PracticeLinkerOutput = await structured.ainvoke(
        [
            SystemMessage(content=PRACTICE_LINKER_SYSTEM),
            HumanMessage(
                content=(
                    f"Workplace signals:\n{json.dumps(merged, default=str)[:10000]}\n\n"
                    f"Coaching context (Hatch modules + voice training sessions):\n"
                    f"{json.dumps(coaching, default=str)[:6000]}"
                )
            ),
        ]
    )
    payload = result.model_dump()
    logger.info("practice_linker_complete", link_count=len(result.links))
    return {"practice_links": payload}
