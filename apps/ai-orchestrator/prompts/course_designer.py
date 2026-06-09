"""
Educational design principles for micro-module writing (workspace watch Node 4).

Renders ``workspace/course_designer.j2``.
"""

from __future__ import annotations

import json
from typing import Any


def render_course_designer_prompt(*, organization_id: str, analysis: dict[str, Any]) -> str:
    from prompts.registry import render_workspace_prompt

    return render_workspace_prompt(
        "course_designer",
        {
            "organization_id": organization_id,
            "context_json": json.dumps(analysis, ensure_ascii=False, indent=2),
            "analysis": analysis,
        },
    )
