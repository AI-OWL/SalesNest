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
    from app.prompts.registry import render_workspace_prompt

    prompt = render_workspace_prompt(
        "hatch_course_planner_stub",
        {"analysis": analysis, "organization_id": state.get("organization_id")},
    )
    draft = {
        "title": "Suggested micro-module",
        "outline": ["Context recap", "Key behaviors", "Practice scenario"],
        "prompt_preview": prompt[:200],
    }
    logger.info("course_generator produced draft for org=%s", state.get("organization_id"))
    return {**state, "draft_alert": draft}
