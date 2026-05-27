"""Skip low-signal batches to save cost."""

from __future__ import annotations

from typing import Any, Dict, Literal

from langchain_core.messages import HumanMessage, SystemMessage

from workplace_intel.agents.nodes._helpers import context_events_summary, llm_deterministic
from workplace_intel.agents.schemas import PriorityLevel, TriageAction, TriageResult
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger
from workplace_intel.prompts import TRIAGE_SYSTEM

logger = get_logger(__name__)


async def triage_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack") or {}
    events = context_pack.get("events") or []
    if not events:
        triage = TriageResult(
            action=TriageAction.SKIP,
            branch="empty_context_pack",
            priority=PriorityLevel.LOW,
        )
        return {"triage": triage.model_dump()}

    company_dna = state.get("company_dna_summary") or ""
    triage_context = (
        f"{TRIAGE_SYSTEM}\n"
        f"Company DNA summary: {company_dna[:4000]}\n"
        f"Event count: {len(events)}"
    )
    structured = llm_deterministic().with_structured_output(TriageResult)
    result: TriageResult = await structured.ainvoke(
        [
            SystemMessage(content=triage_context),
            HumanMessage(content=context_events_summary(context_pack, max_events=25)),
        ]
    )
    logger.info("triage_complete", action=result.action.value, branch=result.branch)
    return {"triage": result.model_dump()}


def route_after_triage(state: IntelligenceState) -> Literal["pattern_miner", "skip"]:
    triage = state.get("triage") or {}
    if triage.get("action") == TriageAction.SKIP.value:
        return "skip"
    return "pattern_miner"
