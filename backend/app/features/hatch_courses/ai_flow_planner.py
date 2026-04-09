"""
LLM-based block flow planning for Hatch static scaffolding.

Produces the same dict shape as the former hardcoded `get_static_scaffolding` output.
"""

import json
import logging
from collections import Counter
from typing import Any, Dict, List, Optional
from uuid import UUID

import httpx

from app.config import settings

from .context_builder import build_company_context
from .course_manifest import MODULE_MANIFEST, VALID_BLOCK_TYPES
from .course_template import STATIC_COURSE_TEMPLATE
from .wizard_flow_signals import format_wizard_signals_for_prompt

logger = logging.getLogger(__name__)

_VALID_SET = frozenset(VALID_BLOCK_TYPES)


def _non_arena_manifest() -> List[dict]:
    return [m for m in MODULE_MANIFEST if m.get("archetype") != "arena"]


def _arena_manifest_entry() -> dict:
    for m in MODULE_MANIFEST:
        if m.get("archetype") == "arena":
            return m
    raise RuntimeError("MODULE_MANIFEST missing Conversation Arena entry")


def _required_activities_subsequence(required: List[str], content_types: List[str]) -> bool:
    """True if every manifest activity appears in content_types in the same relative order (handles duplicates)."""
    idx = 0
    for block in content_types:
        if idx < len(required) and block == required[idx]:
            idx += 1
    return idx == len(required)


def _validate_activities_in_flow(manifest_mod: dict, content_types: List[str], module_title: str) -> None:
    required: List[str] = list(manifest_mod.get("activities") or [])
    if not required:
        logger.info("[FlowPlanner] Module %r — no required manifest activities", module_title)
        return

    req_counter = Counter(required)
    flow_counter = Counter(content_types)
    insufficient = sorted(
        a for a in req_counter if flow_counter[a] < req_counter[a]
    )
    order_ok = _required_activities_subsequence(required, content_types)

    if insufficient:
        logger.warning(
            "[FlowPlanner] Module %r — insufficient occurrences for manifest activities "
            "(required counts %s, in flow %s); short types: %s",
            module_title,
            dict(req_counter),
            {k: flow_counter[k] for k in req_counter},
            insufficient,
        )
    if not order_ok:
        logger.warning(
            "[FlowPlanner] Module %r — manifest activities are not a subsequence of content_types "
            "(relative order / duplicate positions); required sequence: %s",
            module_title,
            required,
        )
    if not insufficient and order_ok:
        logger.info(
            "[FlowPlanner] Module %r — all %d required manifest activities "
            "(counts + relative order) ✓",
            module_title,
            len(required),
        )


def _validate_intro_complete_boundaries(content_types: List[str], module_title: str) -> None:
    """
    Downstream generation assumes every module flow starts with intro and ends with complete.
    Fail fast if the LLM output violates this (do not rely on prompt compliance alone).
    """
    if content_types[0] != "intro":
        raise ValueError(
            f"Module {module_title!r}: content_types must start with 'intro', "
            f"got {content_types[0]!r}"
        )
    if content_types[-1] != "complete":
        raise ValueError(
            f"Module {module_title!r}: content_types must end with 'complete', "
            f"got {content_types[-1]!r}"
        )


def _warn_invalid_block_types(content_types: List[str], module_title: str) -> None:
    bad = [b for b in content_types if b not in _VALID_SET]
    if bad:
        logger.warning(
            "[FlowPlanner] Module %r contains invalid block types (not in VALID_BLOCK_TYPES): %s",
            module_title,
            bad,
        )


async def plan_block_flows(
    organization_id: UUID,
    course_title: Optional[str] = None,
    course_description: Optional[str] = None,
    wizard_signals: Optional[Dict[str, Any]] = None,
) -> dict:
    """
    Plan AI-driven content_types for each non-arena module; patch arena from manifest.

    Return shape matches legacy get_static_scaffolding: title, description, modules[].
    """
    api_key = settings.OPENAI_API_KEY
    if not api_key:
        raise ValueError("OPENAI_API_KEY not configured")

    manifest_slice = _non_arena_manifest()

    logger.info(
        "[FlowPlanner] *** AI block flow planning started *** org=%s | %d non-arena modules: %s",
        organization_id,
        len(manifest_slice),
        [m["title"] for m in manifest_slice],
    )

    company_context = build_company_context(organization_id)
    title_out = course_title if course_title is not None else STATIC_COURSE_TEMPLATE["title"]
    desc_out = (
        course_description if course_description is not None else STATIC_COURSE_TEMPLATE["description"]
    )

    logger.info(
        "[FlowPlanner] Course title=%r | Company context length=%d chars",
        title_out,
        len(company_context),
    )

    manifest_json = json.dumps(
        [
            {
                "title": m["title"],
                "description": m["description"],
                "activities": m["activities"],
            }
            for m in manifest_slice
        ],
        indent=2,
    )
    valid_types_str = json.dumps(list(VALID_BLOCK_TYPES))

    wizard_block = format_wizard_signals_for_prompt(wizard_signals)
    wizard_system_extra = ""
    if wizard_block:
        wizard_system_extra = (
            "\n\nWhen ADMIN WIZARD SIGNALS appear in the user message:\n"
            "1. Add extra read+quiz pairs AND additional activity_* blocks between activities "
            "in the named emphasis modules — go deeper there than you would by default.\n"
            "2. Keep all other modules at minimum depth — do not add extra blocks to non-emphasized modules.\n"
            "3. If existing training materials are mentioned, reference them in read block content "
            "for the relevant modules.\n"
            "4. Never omit, duplicate incorrectly, or reorder required manifest activities.\n"
            "5. The contrast matters — emphasized modules should visibly have more read+quiz pairs "
            "than non-emphasized ones."
        )
        logger.info(
            "[FlowPlanner] Wizard signals injected into prompt | emphasis_modules=%s",
            wizard_signals.get("emphasis_modules") if wizard_signals else [],
        )
    else:
        logger.info("[FlowPlanner] No wizard signals — company context only")

    system_prompt = f"""You are a sales training curriculum flow designer. You will receive company context and a fixed module manifest.

MODULE MANIFEST (non-arena modules only, in course order — do NOT include Conversation Arena):
{manifest_json}

VALID BLOCK TYPES (the ONLY strings allowed inside any content_types array):
{valid_types_str}

Your task: output a JSON object with key "modules" whose value is an array of EXACTLY {len(manifest_slice)} objects, one per manifest module IN THE SAME ORDER. Each object must have only:
{{ "content_types": [ ... ] }}

Rules for EVERY non-arena module's content_types array:
1. First element MUST be "intro". Last element MUST be "complete".
2. Every string in that module's "activities" list from the manifest MUST appear in content_types, in the SAME RELATIVE ORDER as listed in the manifest (hard requirements).
3. Immediately before EACH activity from the manifest (each activity_* , note_* , or read_personality_types), there MUST be at least one "read" followed immediately by one "quiz" (i.e. ... "read", "quiz", <that activity>, ...). If the activity is itself a note_* or read_personality_types, the same rule applies: read → quiz → that block.
4. You MAY insert additional "read" and/or "quiz" blocks between activities for pacing; use judgment from activity complexity and company context.
5. You MAY also insert additional activity_* blocks from VALID BLOCK TYPES where they reinforce the module's learning goal — not just read/quiz blocks. For example, adding a second activity_objection_autopsy or an activity_call_kill in an objection-focused module is valid if it adds value.
6. You MAY insert extra "note_*" blocks where contextually helpful (only types from VALID BLOCK TYPES).
7. Use ONLY values from VALID BLOCK TYPES — no other strings.
8. Do NOT include keys has_milestone_call, has_assessment_quiz, title, or description inside each module object — only content_types.

Do NOT output the Conversation Arena module. It will be appended separately.

Return ONLY valid JSON: {{ "modules": [ {{ "content_types": [...] }}, ... ] }}{wizard_system_extra}"""

    user_prompt_parts = [
        f"COMPANY CONTEXT:\n{company_context}",
    ]
    if wizard_block:
        user_prompt_parts.append(wizard_block)
    user_prompt_parts.append(f"Design block flows for all {len(manifest_slice)} modules.")
    user_prompt = "\n\n".join(user_prompt_parts)

    logger.info(
        "[FlowPlanner] Calling OpenAI API (model=gpt-5-mini-2025-08-07, reasoning_effort=low) ..."
    )

    async with httpx.AsyncClient(timeout=120.0) as client:
        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "gpt-5-mini-2025-08-07",
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "response_format": {"type": "json_object"},
                "reasoning_effort": "low",
            },
        )
        response.raise_for_status()
        data = response.json()
        raw = data["choices"][0]["message"]["content"]
        parsed = json.loads(raw)

    logger.info(
        "[FlowPlanner] OpenAI call succeeded ✓ | response length=%d chars",
        len(raw),
    )

    llm_modules: List[Any] = parsed.get("modules") or []

    logger.info(
        "[FlowPlanner] Raw LLM output — %d module flows received:\n%s",
        len(llm_modules),
        json.dumps([m.get("content_types") for m in llm_modules], indent=2),
    )

    if len(llm_modules) != len(manifest_slice):
        logger.error(
            "[FlowPlanner] Module count mismatch — expected %d, got %d. Aborting.",
            len(manifest_slice),
            len(llm_modules),
        )
        raise ValueError(
            f"Expected {len(manifest_slice)} modules from LLM, got {len(llm_modules)}"
        )

    out_modules: List[Dict[str, Any]] = []
    for manifest_mod, llm_mod in zip(manifest_slice, llm_modules):
        if not isinstance(llm_mod, dict):
            raise ValueError("Each LLM module must be an object")
        content_types = llm_mod.get("content_types")
        if not isinstance(content_types, list) or not content_types:
            raise ValueError(f"Invalid content_types for module {manifest_mod['title']!r}")
        content_types = [str(x) for x in content_types]

        _validate_intro_complete_boundaries(content_types, manifest_mod["title"])
        _warn_invalid_block_types(content_types, manifest_mod["title"])
        _validate_activities_in_flow(manifest_mod, content_types, manifest_mod["title"])

        logger.info(
            "[FlowPlanner] Module %r → %d blocks: %s",
            manifest_mod["title"],
            len(content_types),
            content_types,
        )

        out_modules.append(
            {
                "title": manifest_mod["title"],
                "description": manifest_mod["description"],
                "content_types": content_types,
                "has_milestone_call": False,
                "has_assessment_quiz": False,
                "archetype": manifest_mod.get("archetype"),
            }
        )

    arena = _arena_manifest_entry()
    out_modules.append(
        {
            "title": arena["title"],
            "description": arena["description"],
            "content_types": ["arena_intro"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
            "archetype": "arena",
        }
    )

    logger.info("[FlowPlanner] Arena module appended (hardcoded: arena_intro) ✓")

    logger.info(
        "[FlowPlanner] *** Done *** Produced %d modules (incl. arena) for org=%s | Title=%r",
        len(out_modules),
        organization_id,
        title_out,
    )

    return {
        "title": title_out,
        "description": desc_out,
        "modules": out_modules,
    }