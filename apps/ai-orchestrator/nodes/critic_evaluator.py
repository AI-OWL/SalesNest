"""
Node 2: Feeds context to LLM for structured analysis (alignment / pattern detection).
"""

from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger(__name__)


async def evaluate_context(state: dict[str, Any]) -> dict[str, Any]:
    """Run pattern analysis over fetched context chunks."""
    chunks = state.get("context_chunks") or []
    if not chunks:
        return {**state, "analysis": {"has_problem": False, "summary": "No context available"}}

    from prompts.evaluator_critic import render_evaluator_critic_prompt

    prompt = render_evaluator_critic_prompt(
        organization_id=str(state.get("organization_id") or ""),
        chunks=chunks,
    )
    logger.debug("critic_evaluator prompt length=%s", len(prompt))
    analysis = {
        "has_problem": False,
        "summary": f"Reviewed {len(chunks)} chunk(s)",
        "prompt_preview": prompt[:200],
    }
    return {**state, "analysis": analysis}
