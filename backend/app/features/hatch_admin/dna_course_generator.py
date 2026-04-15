"""
Generate Hatch course scaffolding from Company DNA using OpenAI JSON output.

Preserves static block flows from STATIC_COURSE_TEMPLATE so content generation
and learner screens stay compatible; only titles/descriptions are customized.
"""

import json
import logging
from typing import Any, Dict, List, Optional

import httpx

from app.config import settings
from app.features.hatch_courses.course_template import STATIC_COURSE_TEMPLATE

logger = logging.getLogger(__name__)


async def build_scaffolding_from_dna(
    dna: Dict[str, Any],
    hatch_config: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Returns a scaffolding dict suitable for HatchCourseService.create_modules_from_scaffolding.
    """
    api_key = settings.OPENAI_API_KEY
    if not api_key:
        raise ValueError("OPENAI_API_KEY not configured")

    dna_json = json.dumps(dna, default=str)[:24000]
    cfg_json = json.dumps(hatch_config or {}, default=str)[:12000]

    system = (
        "You are a senior sales enablement consultant. "
        "Return only valid JSON matching the requested schema. "
        "Every module title and description must reference the real company, product, and ICP from the DNA."
    )
    user = f"""Company DNA (JSON):
{dna_json}

Hatch product / training config (JSON):
{cfg_json}

We use exactly nine fixed training tracks (in order), matching the Sales Fundamentals process:
(1) Company Info, (2) Your Role & Impact, (3) Company ICP, (4) Your Pitch,
(5) Your Discovery Questions, (6) Pain Killers, (7) Close, (8) Building Rapport, (9) Follow Up.
The capstone Conversation Arena module is fixed separately — do NOT include it in the modules array.
Return JSON with this shape:
{{
  "course_title": "short title including company name",
  "course_description": "one paragraph",
  "modules": [
    {{"title": "string", "description": "1-2 sentences"}},
    ... exactly 9 objects in the order above
  ]
}}"""

    async with httpx.AsyncClient(timeout=120.0) as client:
        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "gpt-4o-mini",
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.7,
            },
        )
        response.raise_for_status()
        data = response.json()
        raw = data["choices"][0]["message"]["content"]
        parsed = json.loads(raw)

    modules_ai: List[dict] = parsed.get("modules") or []
    if len(modules_ai) != 9:
        raise ValueError(f"Expected 9 modules from LLM, got {len(modules_ai)}")

    static_modules = STATIC_COURSE_TEMPLATE["modules"]
    merged_modules = []
    ai_idx = 0
    for sm in static_modules:
        if sm.get("archetype") == "arena":
            am = {}
        else:
            am = modules_ai[ai_idx] if ai_idx < len(modules_ai) else {}
            ai_idx += 1
        title = (am.get("title") or "").strip() or sm["title"]
        desc = (am.get("description") or "").strip() or sm["description"]
        merged_modules.append(
            {
                "title": title,
                "description": desc,
                "content_types": sm["content_types"],
                "has_milestone_call": sm["has_milestone_call"],
                "has_assessment_quiz": sm["has_assessment_quiz"],
                "archetype": sm.get("archetype"),
            }
        )

    course_title = (parsed.get("course_title") or "").strip() or STATIC_COURSE_TEMPLATE["title"]
    course_description = (parsed.get("course_description") or "").strip() or STATIC_COURSE_TEMPLATE[
        "description"
    ]

    return {
        "title": course_title,
        "description": course_description,
        "modules": merged_modules,
    }
