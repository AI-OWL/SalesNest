#!/usr/bin/env python3
"""Regenerate sample read/examples screens and report moment quality breakdown."""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
from typing import Any, Dict, List
from uuid import UUID

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.bootstrap_paths import ensure_hatch_importable  # noqa: E402
from app.database import get_db_session  # noqa: E402
from app.features.auth.dev_auth import ensure_dev_profile  # noqa: E402
from app.features.hatch_courses.course_pedagogy import (  # noqa: E402
    build_module_block_flow,
    classify_read_screen,
)

ensure_hatch_importable()
from hatch.custom_course.content import payload_for_pedagogy_block  # noqa: E402


TEST_MODULES = [
    {
        "label": "ICP / factual",
        "module_title": "Ideal Customer Profile",
        "module_description": "Who we sell to, firmographics, and buyer priorities.",
        "lesson_topics": [
            "Defining our ICP and firmographic fit",
            "Buyer roles and what each cares about",
            "Good and bad examples",
        ],
        "lesson_index": 0,
        "planner_hint": "Which companies and titles are in our ICP and why they fit",
    },
    {
        "label": "Skill / technique",
        "module_title": "Discovery & Qualification",
        "module_description": "Ask questions that uncover pain, urgency, and fit.",
        "lesson_topics": [
            "Open vs closed discovery questions",
            "Layering follow-up questions",
            "Good and bad examples",
        ],
        "lesson_index": 0,
        "planner_hint": "How to layer discovery questions without interrogating the buyer",
    },
    {
        "label": "Objection handling",
        "module_title": "Handling Pricing Objections",
        "module_description": "Respond to price pushback with value and confidence.",
        "lesson_topics": [
            "Why price objections happen",
            "Reframing price as investment",
            "Good and bad examples",
        ],
        "lesson_index": 0,
        "planner_hint": "Reframe a pricing objection without discounting immediately",
    },
]


def _concept_segments(moments: List[Dict[str, Any]]) -> List[List[Dict[str, Any]]]:
    segments: List[List[Dict[str, Any]]] = []
    current: List[Dict[str, Any]] = []
    for m in moments:
        if not isinstance(m, dict):
            continue
        if m.get("kind") == "point" and current:
            segments.append(current)
            current = [m]
        else:
            current.append(m)
    if current:
        segments.append(current)
    return segments


def analyze_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    moments = [m for m in (payload.get("moments") or []) if isinstance(m, dict)]
    kinds = [str(m.get("kind") or "") for m in moments]
    breakdown = {
        "point": kinds.count("point"),
        "quote": kinds.count("quote"),
        "avoid": kinds.count("avoid"),
    }
    total = len(moments)

    multi_quote_segments: List[Dict[str, Any]] = []
    for i, seg in enumerate(_concept_segments(moments), start=1):
        quote_count = sum(1 for m in seg if m.get("kind") == "quote")
        if quote_count > 1:
            multi_quote_segments.append({"segment": i, "quote_count": quote_count})

    scripted_before_teaching: List[int] = []
    point_seen = 0
    for i, m in enumerate(moments):
        kind = m.get("kind")
        if kind == "point":
            point_seen += 1
        elif kind in ("quote", "avoid") and point_seen == 0:
            scripted_before_teaching.append(i)

    return {
        "title": payload.get("title"),
        "total_moments": total,
        "breakdown": breakdown,
        "multi_quote_per_concept": multi_quote_segments,
        "scripted_before_any_point": scripted_before_teaching,
    }


async def generate_screen(
    org_id: UUID,
    *,
    module_title: str,
    module_description: str,
    lesson_topics: List[str],
    block_flow: List[str],
    block_index: int,
    brief_topic: str,
) -> Dict[str, Any]:
    meta = {
        "pedagogy": "sales_ramp",
        "lesson_topics": lesson_topics,
        "creation_brief": f"Test regen for {module_title}",
        "difficulty": "standard",
    }
    payload = await payload_for_pedagogy_block(
        org_id,
        module_title,
        module_description,
        "read",
        block_flow,
        block_index,
        meta,
        brief={"topic": brief_topic},
    )
    role = classify_read_screen(block_flow, block_index)
    return {
        "role": role,
        "block_index": block_index,
        "brief_topic": brief_topic,
        "payload": payload,
        "analysis": analyze_payload(payload or {}),
    }


async def main() -> int:
    with get_db_session() as db:
        profile = ensure_dev_profile(db)
        org_id = profile.organization_id

    results: List[Dict[str, Any]] = []
    for mod in TEST_MODULES:
        block_flow = build_module_block_flow(
            len(mod["lesson_topics"]),
            module_title=mod["module_title"],
        )
        read_indices = [i for i, bt in enumerate(block_flow) if bt == "read"]
        lesson_block_index = read_indices[mod["lesson_index"]]
        examples_block_index = read_indices[-1]

        lesson = await generate_screen(
            org_id,
            module_title=mod["module_title"],
            module_description=mod["module_description"],
            lesson_topics=mod["lesson_topics"],
            block_flow=block_flow,
            block_index=lesson_block_index,
            brief_topic=mod["planner_hint"],
        )
        examples = await generate_screen(
            org_id,
            module_title=mod["module_title"],
            module_description=mod["module_description"],
            lesson_topics=mod["lesson_topics"],
            block_flow=block_flow,
            block_index=examples_block_index,
            brief_topic="Good and bad examples on a live call",
        )
        results.append(
            {
                "module_label": mod["label"],
                "module_title": mod["module_title"],
                "screens": [lesson, examples],
            }
        )

    print(json.dumps(results, indent=2, default=str))
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
