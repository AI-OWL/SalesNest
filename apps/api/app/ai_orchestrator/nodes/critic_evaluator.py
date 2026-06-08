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

    from app.prompts.registry import render_workspace_prompt

    prompt = render_workspace_prompt(
        "pattern_analysis",
        {"chunks": chunks, "organization_id": state.get("organization_id")},
    )
    logger.debug("critic_evaluator prompt length=%s", len(prompt))
    # LLM call wired in Flow B; stub analysis keeps graph runnable without keys
    analysis = {
        "has_problem": False,
        "summary": f"Reviewed {len(chunks)} chunk(s)",
        "prompt_preview": prompt[:200],
    }
    return {**state, "analysis": analysis}
