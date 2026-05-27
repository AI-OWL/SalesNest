"""Parallel mistake + urgent-problem specialists."""

from __future__ import annotations

import asyncio
import json
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from workplace_intel.agents.nodes._helpers import context_events_summary, llm_deterministic
from workplace_intel.agents.schemas import MistakeExtractorOutput, ProblemSpotterOutput
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger
from workplace_intel.prompts import MISTAKE_EXTRACTOR_SYSTEM, PROBLEM_SPOTTER_SYSTEM

logger = get_logger(__name__)


async def mistake_extractor_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack") or {}
    reference = state.get("company_dna_summary") or state.get("coaching_insights") or {}
    structured = llm_deterministic().with_structured_output(MistakeExtractorOutput)
    result: MistakeExtractorOutput = await structured.ainvoke(
        [
            SystemMessage(content=MISTAKE_EXTRACTOR_SYSTEM),
            HumanMessage(
                content=(
                    f"Reference profile:\n{json.dumps(reference, default=str)[:6000]}\n\n"
                    f"Events:\n{context_events_summary(context_pack)}"
                )
            ),
        ]
    )
    logger.info("mistake_extractor_complete", mistake_count=len(result.items))
    return {"mistakes": result.model_dump()}


async def problem_spotter_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack") or {}
    structured = llm_deterministic().with_structured_output(ProblemSpotterOutput)
    result: ProblemSpotterOutput = await structured.ainvoke(
        [
            SystemMessage(content=PROBLEM_SPOTTER_SYSTEM),
            HumanMessage(content=context_events_summary(context_pack)),
        ]
    )
    logger.info("problem_spotter_complete", problem_count=len(result.items))
    return {"problems": result.model_dump()}


async def parallel_specialists_node(state: IntelligenceState) -> Dict[str, Any]:
    mistake_result, problem_result = await asyncio.gather(
        mistake_extractor_node(state),
        problem_spotter_node(state),
    )
    merged: Dict[str, Any] = {}
    merged.update(mistake_result)
    merged.update(problem_result)
    return merged
