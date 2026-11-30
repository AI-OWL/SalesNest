"""
LLM-based block flow planning for Hatch static scaffolding.

The model returns per-module `reasoning` (logged only) plus `content_types`. The public return
dict matches legacy `get_static_scaffolding`: title, description, modules with content_types only.
"""

import json
import logging
from collections import Counter
from typing import Any, Dict, List, Optional
from uuid import UUID

import httpx

from app.config import settings

from .context_builder import build_company_context
from .course_manifest import VALID_BLOCK_TYPES, manifest_for_course_profile
from .course_template import STATIC_COURSE_TEMPLATE
from .new_hire_course import (
    NEW_HIRE_COURSE_META,
    CourseProfile,
    default_content_types_for_title,
    ensure_checkpoints_in_content_types,
    new_hire_canonical_tail,
    new_hire_static_course_template,
    order_index_for_new_hire_title,
    validate_new_hire_module_flow,
)
from .wizard_flow_signals import format_wizard_signals_for_prompt

logger = logging.getLogger(__name__)

_VALID_SET = frozenset(VALID_BLOCK_TYPES)


def _non_arena_manifest(course_profile: CourseProfile) -> List[dict]:
    return [m for m in manifest_for_course_profile(course_profile) if m.get("archetype") != "arena"]


def _arena_manifest_entry(course_profile: CourseProfile) -> Optional[dict]:
    if course_profile == "new_hire":
        return None
    for m in manifest_for_course_profile(course_profile):
        if m.get("archetype") == "arena":
            return m
    raise RuntimeError("MODULE_MANIFEST missing Conversation Arena entry")


def _default_flow_for_module(manifest_mod: dict, *, course_profile: CourseProfile) -> List[str]:
    title = manifest_mod.get("title") or ""
    desc = manifest_mod.get("description") or ""
    if course_profile == "new_hire":
        defaults = default_content_types_for_title(title)
        if defaults:
            order_idx = order_index_for_new_hire_title(title) or 0
            flow = new_hire_canonical_tail(list(defaults), order_index=order_idx)
            return _ensure_module_assessment_before_complete(flow)
        blocks: List[str] = ["intro", "read", "read", "quiz"]
        blocks.extend(list(manifest_mod.get("activities") or []))
        return _ensure_module_assessment_before_complete(blocks)

    from .course_pedagogy import build_module_block_flow

    activities = list(manifest_mod.get("activities") or [])
    act = str(activities[0]) if activities else None
    return build_module_block_flow(
        3,
        module_title=title,
        module_description=desc,
        activity=act,
    )


def _ensure_lesson_video_before_each_read(content_types: List[str]) -> List[str]:
    """Deprecated — course video pipeline no longer injects Watch steps into flows."""
    return [str(x) for x in content_types]


# Back-compat alias used by older call sites / tests
def _ensure_lesson_video_after_intro(content_types: List[str]) -> List[str]:
    return _ensure_lesson_video_before_each_read(content_types)


def _required_activities_subsequence(required: List[str], content_types: List[str]) -> bool:
    """True if every manifest activity appears in content_types in the same relative order (handles duplicates)."""
    idx = 0
    for block in content_types:
        if idx < len(required) and block == required[idx]:
            idx += 1
    return idx == len(required)


def _validate_activities_in_flow(
    manifest_mod: dict, content_types: List[str], module_title: str
) -> None:
    required: List[str] = list(manifest_mod.get("activities") or [])
    if not required:
        logger.info("[FlowPlanner] Module %r — no required manifest activities", module_title)
        return

    req_counter = Counter(required)
    flow_counter = Counter(content_types)
    insufficient = sorted(a for a in req_counter if flow_counter[a] < req_counter[a])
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


def _ensure_module_assessment_before_complete(content_types: List[str]) -> List[str]:
    """
    Force `module_assessment` then `module_assessment_report` immediately before `complete`
    for non-arena flows, and guarantee a quiz before the voice call.
    """
    from .course_pedagogy import ensure_pre_assessment_practice

    ct = [str(x) for x in content_types]
    if len(ct) < 2 or ct[-1] != "complete":
        return ct
    ct = [x for x in ct if x not in ("module_assessment", "module_assessment_report")]
    if not ct or ct[-1] != "complete":
        return ct
    idx = len(ct) - 1  # index of "complete"
    ct.insert(idx, "module_assessment_report")
    ct.insert(idx, "module_assessment")
    return ensure_pre_assessment_practice(ct)


def _validate_intro_complete_boundaries(content_types: List[str], module_title: str) -> None:
    """
    Downstream generation assumes every module flow starts with intro and ends with complete,
    with module_assessment then module_assessment_report before complete.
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
    if (
        len(content_types) < 3
        or content_types[-3] != "module_assessment"
        or content_types[-2] != "module_assessment_report"
    ):
        raise ValueError(
            f"Module {module_title!r}: content_types must end with "
            f"['module_assessment', 'module_assessment_report', 'complete'], "
            f"got tail={content_types[-3:]!r}"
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
    *,
    course_profile: CourseProfile = "new_hire",
) -> dict:
    """
    Plan AI-driven content_types for each non-arena module; patch arena from manifest.

    Return shape matches legacy get_static_scaffolding: title, description, modules[].
    """
    api_key = settings.OPENAI_API_KEY
    if not api_key:
        raise ValueError("OPENAI_API_KEY not configured")

    manifest_slice = _non_arena_manifest(course_profile)

    logger.info(
        "[FlowPlanner] *** AI block flow planning started *** org=%s profile=%s | "
        "%d non-arena modules: %s",
        organization_id,
        course_profile,
        len(manifest_slice),
        [m["title"] for m in manifest_slice],
    )

    company_context = build_company_context(organization_id)
    if course_profile == "new_hire":
        template_meta = new_hire_static_course_template()
        default_title = NEW_HIRE_COURSE_META["title"]
        default_desc = NEW_HIRE_COURSE_META["description"]
    else:
        template_meta = STATIC_COURSE_TEMPLATE
        default_title = STATIC_COURSE_TEMPLATE["title"]
        default_desc = STATIC_COURSE_TEMPLATE["description"]

    title_out = course_title if course_title is not None else default_title
    desc_out = course_description if course_description is not None else default_desc
    _ = template_meta  # reserved for future template-driven hints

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
            "1. In the named emphasis modules, add extra read+quiz pairs AND additional activity_* "
            "blocks beyond what complexity alone would suggest — go deeper there.\n"
            "2. In other modules, still apply the reasoning framework: include every activity the "
            "module truly needs for its skills; do not add filler only to match emphasis length, "
            "and do not strip activities from a complex module just because it is not emphasized.\n"
            "3. If existing training materials are mentioned, reference them in read block content "
            "for the relevant modules.\n"
            "4. Never omit, duplicate incorrectly, or reorder required manifest activities.\n"
            "5. Emphasized modules should still read as deeper than sibling modules when their "
            "natural complexity is similar — the gap should be visible in read+quiz depth and practice.\n"
            "6. If team_pain_points are present, modules that directly address those pains should "
            "go deeper even when not explicitly listed in emphasis_modules.\n"
            "7. If team_goals are present, reference those goals in the reasoning for relevant modules."
        )
        logger.info(
            "[FlowPlanner] Wizard signals injected into prompt | emphasis_modules=%s",
            wizard_signals.get("emphasis_modules") if wizard_signals else [],
        )
    else:
        logger.info("[FlowPlanner] No wizard signals — company context only")

    # Keep \n outside f-string expressions (Black / older Python parsers reject them).
    manifest_scope = (
        "all modules"
        if course_profile == "new_hire"
        else "non-arena modules only, in course order — do NOT include Conversation Arena"
    )
    arena_exclusion_note = (
        ""
        if course_profile == "new_hire"
        else ("Do NOT output the Conversation Arena module. " "It will be appended separately.\n\n")
    )

    system_prompt = f"""You are a sales training curriculum flow designer. You will receive company context and a fixed module manifest.

MODULE MANIFEST ({manifest_scope}):
{manifest_json}

VALID BLOCK TYPES (the ONLY strings allowed inside any content_types array):
{valid_types_str}

Before you finalize content_types for each module, think step by step (and write this in the "reasoning" field for that module):
- What core skill or outcome must this module deliver for the rep?
- How many short read+quiz cycles does that complexity warrant? Prefer MORE short reads (one idea each) over FEWER dense reads. Simple topic → a few short reads; several sub-skills → more short reads, never one long wall of text.
- Which activity_* (and note_* / read_personality_types if needed) from VALID BLOCK TYPES best let the rep practice that specific skill — use multiple activities when the module genuinely covers multiple distinct practice needs, and fewer when one focused practice block suffices?
- Where should short reads land so a post-read comprehension check (nested on the
  read, not a separate checkpoint_* screen) can reinforce each idea?
- What total block count fits that complexity (shorter content per read, more screens when needed)?

Your reasoning must be consistent with and justify the content_types you choose.

Your task: output a JSON object with key "modules" whose value is an array of EXACTLY {len(manifest_slice)} objects, one per manifest module IN THE SAME ORDER. Each object must have:
{{ "reasoning": "<brief paragraph tying the four points above to this module>", "content_types": [ ... ] }}

Do NOT include keys has_milestone_call, has_assessment_quiz, title, or description inside each module object.

Rules for EVERY non-arena module's content_types array:
1. First element MUST be "intro". Last element MUST be "complete". The last three elements MUST be exactly "module_assessment", then "module_assessment_report", then "complete" (voice assessment, in-module AI mentor debrief on that call, then completion). No blocks after "module_assessment" except that pair and "complete".
2. Every string in that module's "activities" list from the manifest MUST appear in content_types, in the SAME RELATIVE ORDER as listed in the manifest (hard requirements).
3. Immediately before EACH activity from the manifest (each activity_* , note_* , or read_personality_types), there MUST be at least one "read" followed immediately by one "quiz" (i.e. ... "read", "quiz", <that activity>, ...). If the activity is itself a note_* or read_personality_types, the same rule applies: read → quiz → that block.
4. You MAY insert additional "read" and/or "quiz" blocks between activities for pacing; prefer additional SHORT reads (one idea each) over fewer dense reads. Use judgment from activity complexity and company context.
5. You MAY also insert additional activity_* blocks from VALID BLOCK TYPES where they reinforce the module's learning goal — not just read/quiz blocks. Choose as many distinct activities as the module truly needs; a multi-skill module may require several activity blocks, a narrow module may need only one.
6. Do NOT insert checkpoint_* screens into content_types. Post-read comprehension checks
   are nested on each read block's content (Feature 1) and are not separate flow screens.
7. You MAY insert extra "note_*" blocks where contextually helpful (only types from VALID BLOCK TYPES).
8. Use ONLY values from VALID BLOCK TYPES — no other strings.
9. For custom (non–new-hire) courses, after lesson reads include exactly ONE examples block
   (a read_*_examples type), then optional activity_* blocks, then knowledge_check, then
   read_*_practice_intro, then module_assessment, module_assessment_report, complete.
10. Do NOT insert checkpoint_* block types — post-read checks nest inside read JSON.

{arena_exclusion_note}Return ONLY valid JSON: {{ "modules": [ {{ "reasoning": "...", "content_types": [...] }}, ... ] }}{wizard_system_extra}"""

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
        logger.warning(
            "[FlowPlanner] Module count mismatch — expected %d, got %d; using defaults per module",
            len(manifest_slice),
            len(llm_modules),
        )
        llm_modules = [{} for _ in manifest_slice]

    out_modules: List[Dict[str, Any]] = []
    for idx, manifest_mod in enumerate(manifest_slice):
        llm_mod = llm_modules[idx] if idx < len(llm_modules) else {}
        if not isinstance(llm_mod, dict):
            llm_mod = {}

        reasoning_raw = llm_mod.get("reasoning")
        if reasoning_raw is None or (isinstance(reasoning_raw, str) and not reasoning_raw.strip()):
            logger.warning(
                "[FlowPlanner] Module %r — missing or empty 'reasoning' from LLM; continuing with content_types only",
                manifest_mod["title"],
            )
        else:
            reasoning_text = (
                reasoning_raw.strip()
                if isinstance(reasoning_raw, str)
                else str(reasoning_raw).strip()
            )
            logger.info(
                "[FlowPlanner] Module %r — reasoning: %s",
                manifest_mod["title"],
                reasoning_text,
            )

        content_types_raw = llm_mod.get("content_types")
        if isinstance(content_types_raw, list) and content_types_raw:
            from .course_pedagogy import (
                ensure_canonical_custom_module_flow,
                validate_canonical_custom_tail,
            )

            content_types = [str(x) for x in content_types_raw]
            if course_profile == "new_hire":
                order_idx = order_index_for_new_hire_title(manifest_mod.get("title") or "") or 0
                content_types = new_hire_canonical_tail(content_types, order_index=order_idx)
                content_types = _ensure_module_assessment_before_complete(content_types)
            else:
                activities = list(manifest_mod.get("activities") or [])
                content_types = ensure_canonical_custom_module_flow(
                    content_types,
                    module_title=manifest_mod.get("title") or "",
                    module_description=manifest_mod.get("description") or "",
                    activity=str(activities[0]) if activities else None,
                )
            try:
                if course_profile == "new_hire":
                    _validate_intro_complete_boundaries(content_types, manifest_mod["title"])
                    validate_new_hire_module_flow(
                        content_types,
                        order_index=order_index_for_new_hire_title(manifest_mod["title"] or "") or 0,
                        module_title=manifest_mod.get("title") or "",
                    )
                else:
                    validate_canonical_custom_tail(content_types, manifest_mod["title"])
                _warn_invalid_block_types(content_types, manifest_mod["title"])
                _validate_activities_in_flow(manifest_mod, content_types, manifest_mod["title"])
            except ValueError:
                logger.warning(
                    "[FlowPlanner] Module %r — LLM flow failed validation; using default flow",
                    manifest_mod["title"],
                )
                content_types = _default_flow_for_module(
                    manifest_mod, course_profile=course_profile
                )
        else:
            logger.warning(
                "[FlowPlanner] Module %r — invalid/missing content_types; using default flow",
                manifest_mod["title"],
            )
            content_types = _default_flow_for_module(
                manifest_mod, course_profile=course_profile
            )

        # Feature 1: do not auto-insert mid-module checkpoint_* screens.
        content_types = ensure_checkpoints_in_content_types(
            content_types,
            rotation_offset=idx,
        )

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

    arena = _arena_manifest_entry(course_profile)
    if arena is not None:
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
        "[FlowPlanner] *** Done *** Produced %d modules for org=%s profile=%s | Title=%r",
        len(out_modules),
        organization_id,
        course_profile,
        title_out,
    )

    return {
        "title": title_out,
        "description": desc_out,
        "modules": out_modules,
    }
