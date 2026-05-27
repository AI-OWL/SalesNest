"""Draft Hatch module proposals from signals + practice links."""

from __future__ import annotations

import json
from typing import Any, Dict

from langchain_core.messages import HumanMessage, SystemMessage

from workplace_intel.agents.nodes._helpers import llm_creative
from workplace_intel.agents.schemas import CurriculumDrafterOutput
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger
from workplace_intel.prompts import CURRICULUM_DRAFTER_SYSTEM

logger = get_logger(__name__)


async def curriculum_drafter_node(state: IntelligenceState) -> Dict[str, Any]:
    merged = state.get("merged_signals") or {}
    practice_links = state.get("practice_links") or {}
    company_dna = state.get("company_dna_summary") or ""
    structured = llm_creative().with_structured_output(CurriculumDrafterOutput)
    result: CurriculumDrafterOutput = await structured.ainvoke(
        [
            SystemMessage(content=CURRICULUM_DRAFTER_SYSTEM),
            HumanMessage(
                content=(
                    f"Company DNA:\n{company_dna[:5000]}\n\n"
                    f"Merged workplace signals:\n{json.dumps(merged, default=str)[:10000]}\n\n"
                    f"Practice score links:\n{json.dumps(practice_links, default=str)[:4000]}"
                )
            ),
        ]
    )
    proposals = [p.model_dump() for p in result.proposals]
    logger.info("curriculum_drafter_complete", proposal_count=len(proposals))
    return {"curriculum": proposals}
