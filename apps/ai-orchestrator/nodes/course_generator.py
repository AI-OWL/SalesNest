"""
Node 4: Content generation LLM executing admin commands for micro-module drafts.
"""

from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger(__name__)


async def draft_course_content(state: dict[str, Any]) -> dict[str, Any]:
    """Produce a draft admin brief or course outline from analysis output."""
    analysis = state.get("analysis") or {}
    from prompts.course_designer import render_course_designer_prompt

    prompt = render_course_designer_prompt(
        organization_id=str(state.get("organization_id") or ""),
        analysis=analysis,
    )
    draft = {
        "title": "Suggested micro-module",
        "outline": ["Context recap", "Key behaviors", "Practice scenario"],
        "prompt_preview": prompt[:200],
    }
    logger.info("course_generator produced draft for org=%s", state.get("organization_id"))
    return {**state, "draft_alert": draft}
