"""Filter weak proposals; require evidence before human review."""

from __future__ import annotations

import json
from typing import Any, Dict, List

from langchain_core.messages import HumanMessage, SystemMessage

from workplace_intel.agents.nodes._helpers import llm_deterministic
from workplace_intel.agents.schemas import QualityCheckOutput
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger
from workplace_intel.prompts import QUALITY_CHECK_SYSTEM

logger = get_logger(__name__)


async def quality_check_node(state: IntelligenceState) -> Dict[str, Any]:
    proposals: List[Dict[str, Any]] = list(state.get("curriculum") or [])
    merged = state.get("merged_signals") or {}

    if not proposals:
        logger.info("quality_check_empty_proposals")
        return {
            "curriculum": [],
            "quality_report": {"kept": 0, "dropped": 0, "notes": ["no_proposals"]},
        }

    structured = llm_deterministic().with_structured_output(QualityCheckOutput)
    result: QualityCheckOutput = await structured.ainvoke(
        [
            SystemMessage(content=QUALITY_CHECK_SYSTEM),
            HumanMessage(
                content=(
                    f"Signals:\n{json.dumps(merged, default=str)[:12000]}\n\n"
                    f"Proposals:\n{json.dumps(proposals, default=str)[:12000]}"
                )
            ),
        ]
    )

    kept_titles = {p.module_title.strip().lower() for p in result.approved_proposals}
    filtered = [p for p in proposals if (p.get("module_title") or "").strip().lower() in kept_titles]
    if not filtered and result.approved_proposals:
        filtered = [p.model_dump() for p in result.approved_proposals]

    report = {
        "kept": len(filtered),
        "dropped": max(0, len(proposals) - len(filtered)),
        "issues": [i.model_dump() for i in result.issues],
        "summary": result.summary,
    }
    logger.info("quality_check_complete", **{k: report[k] for k in ("kept", "dropped")})
    return {"curriculum": filtered, "quality_report": report}
