"""
Content Generator v2 - Two-pass generation for higher quality content.

Pass 1 (Planner): Given module topic + block flow + product context,
        generate a content outline — one sentence per screen describing
        what that specific screen should cover.

Pass 2 (Generator): For each screen, focused call with:
        - That screen type's specific schema + guidelines + example
        - The planner's brief for that screen
        - Product context
        → Produces one high-quality payload per call

Three-phase parallel architecture:
  Phase 1 — All module planners run simultaneously (no semaphore, ~5s total)
  Phase 2 — ALL screens across ALL modules in one flat asyncio.gather with semaphore=8 (~25-35s)
  Phase 2a′ — postReadCheck packs nested on each read (grounded on Phase 2 payloads)
  Phase 2b — trailing pre-assessment quiz grounded on taught points
  Phase 3 — Sequential DB writes per module (~1s)

Null bytes from OpenAI are stripped before DB writes (_strip_null_bytes).
"""

import asyncio
import copy
import json
import logging
import os
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

import httpx

from app.config import settings
from app.database import get_db_session
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_modules import HatchModule


def _strip_lesson_video_from_flow(content_types: List[str]) -> List[str]:
    return [str(x) for x in content_types if str(x).strip().lower() != "lesson_video"]


@dataclass(frozen=True)
class _ModuleGenPlan:
    """In-memory module snapshot — avoids holding a DB session during LLM calls."""

    id: UUID
    title: str
    description: str
    block_flow: List[str]
    source_document: Optional[str]
    has_milestone_call: bool
    has_assessment_quiz: bool
    module_metadata: Dict[str, Any]
    course_prior_material: str = ""


from app.lib.human_copy import humanize_course_label, humanize_generated_payload

from .activity_payload_coerce import coerce_activity_payload
from .block_registry import build_single_block_prompt, get_block_prompt
from .context_builder import build_company_context
from .course_pedagogy import admin_subject_text
from .generation_prompts import planner_system_prompt, screen_system_prompt
from .lesson_sequence import (
    COURSE_SOURCE_EXCERPT_META_KEY,
    LESSON_PLANS_META_KEY,
    LESSON_SEQUENCE_BLOCK,
    flow_uses_lesson_sequence,
    is_lesson_sequence_block,
    lesson_plan_from_payload,
    lesson_plan_is_usable,
    lesson_sequence_brief,
    normalize_lesson_plan,
)

logger = logging.getLogger(__name__)

# Minimum keys per activity type — used to detect wrong schemas (e.g. guided_practice copy).
_ACTIVITY_REQUIRED_KEYS: Dict[str, frozenset] = {
    "activity_so_what": frozenset({"soWhatPrompts"}),
    "activity_pitch_judge": frozenset({"pitches"}),
    "activity_signal_decoder": frozenset({"signals", "meanings", "pairs"}),
    "activity_call_kill": frozenset({"script"}),
    "activity_objection_autopsy": frozenset({"transcript", "killerLineIndex"}),
    "activity_qualification_funnel": frozenset({"prospects"}),
    "activity_linkedin_autopsy": frozenset({"profileSections"}),
    "activity_personality_jukebox": frozenset({"rounds"}),
    "activity_iceberg_dig": frozenset({"rounds"}),
    "activity_push_or_pause": frozenset({"scenarios"}),
    "activity_wire_tap": frozenset({"lines", "signals"}),
    "activity_conversation_mix": frozenset({"rounds"}),
}

# Minimum keys per universal checkpoint type.
_CHECKPOINT_REQUIRED_KEYS: Dict[str, frozenset] = {
    "checkpoint_fill_blank": frozenset({"sentence", "options", "correct"}),
    "checkpoint_traffic_light": frozenset({"greenLabel", "yellowLabel", "redLabel", "items"}),
    "checkpoint_predict_reveal": frozenset({"question", "options", "correctIndex", "reveal"}),
    "checkpoint_tune_the_line": frozenset(
        {"leftLabel", "rightLabel", "variants", "correctMin", "correctMax"}
    ),
    "checkpoint_build_response": frozenset({"chips"}),
    "checkpoint_circle_category": frozenset({"buyerLine", "categories", "correct"}),
    "checkpoint_rank_priority": frozenset({"items"}),
    "checkpoint_mcq": frozenset({"question", "options", "correct"}),
    "checkpoint_true_false": frozenset({"statement", "correct"}),
    "checkpoint_type_answer": frozenset({"prompt", "acceptedAnswers"}),
}


def _normalize_screen_payload(block_type: str, payload: Any) -> Dict[str, Any]:
    """Unwrap common LLM nesting mistakes and coerce activity payloads."""
    if block_type.startswith("activity_"):
        return coerce_activity_payload(block_type, payload)
    if not isinstance(payload, dict):
        return {}
    result = payload
    if block_type in result and isinstance(result[block_type], dict) and len(result) == 1:
        result = result[block_type]
    for wrap_key in ("payload", "content", "data"):
        wrapped = result.get(wrap_key)
        if isinstance(wrapped, dict) and len(result) == 1:
            result = wrapped
    return result


_READ_MIN_TEACHING_WORDS = 110
_READ_DENSITY_RETRY_HINT = (
    "DENSITY RETRY: the previous JSON was too thin for a learner. "
    "Rewrite as a short blog-style teaching article with FULL 4-Anchor blocks[]: "
    "(1) Hook paragraph 3–5 sentences, (2) Core paragraph 4–6 sentences PLUS steps (3–5), "
    "(3) example_pair with 1–3 sentence sides, (4) Steal-this rule. "
    "Target 150–220 words of teaching (exclude example_pair). "
    "A title plus one short paragraph is a failure."
)


def _is_teaching_read_type(block_type: str) -> bool:
    bt = str(block_type or "").strip().lower()
    if not bt:
        return False
    if bt.startswith(("checkpoint_", "activity_", "quiz", "intro", "module_assessment")):
        return False
    return bt == "read" or bt.startswith("read_")


def _collect_teaching_text(payload: Dict[str, Any]) -> str:
    """Flatten learner-facing teaching prose (exclude good/bad example dialogue)."""
    parts: List[str] = []

    def add(value: Any) -> None:
        if isinstance(value, str) and value.strip():
            parts.append(value.strip())

    for block in payload.get("blocks") or []:
        if not isinstance(block, dict):
            continue
        btype = str(block.get("type") or "").strip().lower()
        if btype == "example_pair":
            continue
        add(block.get("content"))
        for step in block.get("steps") or []:
            add(step)

    for key in ("sections", "reading_sections", "lesson_content", "content", "body"):
        rows = payload.get(key)
        if isinstance(rows, str):
            add(rows)
            continue
        if not isinstance(rows, list):
            continue
        for row in rows:
            if isinstance(row, str):
                add(row)
                continue
            if not isinstance(row, dict):
                continue
            add(row.get("body") or row.get("text") or row.get("content"))
            for item in row.get("items") or []:
                add(item)

    for col in payload.get("columns") or []:
        if not isinstance(col, dict):
            continue
        add(col.get("body") or col.get("text"))
        for items_key in ("introduceItems", "explainItems", "focusItems"):
            for item in col.get(items_key) or []:
                add(item)

    for moment in payload.get("moments") or []:
        if not isinstance(moment, dict):
            continue
        kind = str(moment.get("kind") or "").strip().lower()
        if kind in ("quote", "avoid"):
            continue
        add(moment.get("text"))

    add(payload.get("text") if isinstance(payload.get("text"), str) else None)
    return " ".join(parts)


def _read_teaching_word_count(payload: Any) -> int:
    if not isinstance(payload, dict):
        return 0
    text = _collect_teaching_text(payload)
    return len([w for w in text.split() if w.strip()])


def _read_payload_too_thin(block_type: str, payload: Any) -> bool:
    """True when a teaching read is a stub learners cannot learn from."""
    if not _is_teaching_read_type(block_type):
        return False
    if not isinstance(payload, dict):
        return True
    # Dedicated examples screens are dialogue cards — different density bar.
    bt = str(block_type or "").lower()
    if "example" in bt and isinstance(payload.get("cards"), list):
        return False
    words = _read_teaching_word_count(payload)
    blocks = payload.get("blocks") if isinstance(payload.get("blocks"), list) else []
    para_blocks = [
        b for b in blocks if isinstance(b, dict) and str(b.get("type") or "").lower() == "paragraph"
    ]
    # Generic `read` must carry full 4-Anchor meat, not one stub paragraph.
    if bt == "read" and len(para_blocks) < 2 and words < _READ_MIN_TEACHING_WORDS:
        return True
    return words < _READ_MIN_TEACHING_WORDS


def _guard_module_assessment_payload(
    module_title: str, payload: Any, *, company_context: str = ""
) -> Any:
    """Reject out-of-scope / other-company scenarioBrief from LLM generation."""
    if not isinstance(payload, dict):
        return payload
    from hatch.module_assessment.scope_guard import (
        company_name_from_generation_context,
        default_trainee_scenario_brief,
        guard_assessment_llm_fields,
        lock_assessment_payload_to_company,
    )

    company_name = company_name_from_generation_context(company_context)
    guarded = guard_assessment_llm_fields(
        module_title,
        candidate_brief=(
            str(payload["scenarioBrief"]).strip() if payload.get("scenarioBrief") else None
        ),
        fallback_brief=default_trainee_scenario_brief(module_title, company_name),
        candidate_objectives=(
            payload.get("objectives") if isinstance(payload.get("objectives"), list) else None
        ),
        fallback_objectives=list(payload.get("objectives") or []) or None,
        candidate_questions=(
            payload.get("certificationQuestions")
            if isinstance(payload.get("certificationQuestions"), list)
            else None
        ),
        fallback_questions=list(payload.get("certificationQuestions") or []) or None,
        company_name=company_name,
    )
    out = dict(payload)
    out["scenarioBrief"] = guarded["scenarioBrief"]
    if guarded["objectives"]:
        out["objectives"] = guarded["objectives"]
    if guarded["certificationQuestions"]:
        out["certificationQuestions"] = guarded["certificationQuestions"]
    return lock_assessment_payload_to_company(out, module_title, company_name)


async def _attach_assessment_variants(
    module_title: str,
    payload: Any,
    *,
    company_context: str,
    api_key: str,
    semaphore,
    lesson_excerpt: str = "",
) -> Any:
    """Add assessment_variants[] to module_assessment content when missing (no DB migration)."""
    if not isinstance(payload, dict):
        return payload
    from hatch.module_assessment.scope_guard import company_name_from_generation_context
    from hatch.module_assessment.variants import (
        ASSESSMENT_VARIANT_COUNT,
        build_deterministic_variants,
        has_valid_variants,
        parse_variants_llm_response,
        variants_generation_prompt,
    )

    if has_valid_variants(payload):
        return payload

    company_name = company_name_from_generation_context(company_context)
    user_prompt = variants_generation_prompt(
        module_title=module_title,
        base_payload=payload,
        company_context=company_context,
        lesson_excerpt=lesson_excerpt,
    )
    variants: list[dict] = []
    try:
        raw = await _call_llm(
            api_key=api_key,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You author retry scenarios for sales certification calls. "
                        "Return strict JSON only."
                    ),
                },
                {"role": "user", "content": user_prompt},
            ],
            semaphore=semaphore,
            model="gpt-4o-mini",
            temperature=0.45,
        )
        variants = parse_variants_llm_response(raw)
    except Exception as exc:
        logger.warning("assessment_variants LLM failed for %s: %s", module_title, exc)

    if len(variants) < ASSESSMENT_VARIANT_COUNT:
        variants = build_deterministic_variants(payload, module_title, company_name=company_name)

    from hatch.module_assessment.variants import normalize_variants_list

    canonical = normalize_variants_list(variants)

    out = dict(payload)
    out["assessment_variants"] = canonical[:ASSESSMENT_VARIANT_COUNT]
    return out


def _activity_payload_valid(block_type: str, payload: Dict[str, Any]) -> bool:
    coerced = (
        coerce_activity_payload(block_type, payload)
        if block_type.startswith("activity_")
        else payload
    )
    required = _ACTIVITY_REQUIRED_KEYS.get(block_type)
    if not required:
        return bool(coerced)
    return all(key in coerced and coerced[key] for key in required)


def _checkpoint_payload_valid(block_type: str, payload: Dict[str, Any]) -> bool:
    if not isinstance(payload, dict):
        return False
    required = _CHECKPOINT_REQUIRED_KEYS.get(block_type)
    if not required:
        return bool(payload)
    if not all(
        key in payload and payload[key] is not None and payload[key] != "" for key in required
    ):
        return False
    if block_type == "checkpoint_fill_blank":
        opts = payload.get("options")
        correct = payload.get("correct")
        return (
            isinstance(opts, list)
            and len(opts) >= 2
            and isinstance(correct, str)
            and correct in opts
        )
    if block_type == "checkpoint_predict_reveal":
        opts = payload.get("options")
        idx = payload.get("correctIndex")
        return (
            isinstance(opts, list)
            and len(opts) == 2
            and isinstance(idx, int)
            and idx in (0, 1)
            and bool(str(payload.get("reveal") or "").strip())
        )
    if block_type == "checkpoint_traffic_light":
        items = payload.get("items")
        if not isinstance(items, list) or len(items) < 3:
            return False
        zones = set()
        for item in items:
            if not isinstance(item, dict):
                return False
            if not str(item.get("id") or "").strip():
                return False
            if not str(item.get("text") or "").strip():
                return False
            zone = item.get("zone")
            if zone not in ("green", "yellow", "red"):
                return False
            zones.add(zone)
        return len(zones) >= 2
    if block_type == "checkpoint_build_response":
        chips = payload.get("chips")
        return (
            isinstance(chips, list)
            and len(chips) >= 2
            and all(isinstance(c, str) and c.strip() for c in chips)
        )
    if block_type == "checkpoint_rank_priority":
        items = payload.get("items")
        if not isinstance(items, list) or len(items) < 3:
            return False
        for item in items:
            if not isinstance(item, dict):
                return False
            if not str(item.get("id") or "").strip():
                return False
            if not str(item.get("text") or "").strip():
                return False
        return True
    if block_type == "checkpoint_tune_the_line":
        variants = payload.get("variants")
        try:
            lo = float(payload.get("correctMin"))
            hi = float(payload.get("correctMax"))
        except (TypeError, ValueError):
            return False
        return (
            isinstance(variants, list)
            and len(variants) >= 3
            and all(isinstance(v, str) and v.strip() for v in variants)
            and 0 <= lo <= 100
            and 0 <= hi <= 100
            and bool(str(payload.get("leftLabel") or "").strip())
            and bool(str(payload.get("rightLabel") or "").strip())
        )
    if block_type == "checkpoint_circle_category":
        cats = payload.get("categories")
        correct = payload.get("correct")
        return (
            isinstance(cats, list)
            and len(cats) >= 3
            and all(isinstance(c, str) and c.strip() for c in cats)
            and isinstance(correct, str)
            and correct in cats
            and bool(str(payload.get("buyerLine") or "").strip())
        )
    if block_type == "checkpoint_mcq":
        opts = payload.get("options")
        correct = payload.get("correct")
        return (
            isinstance(opts, list)
            and 3 <= len(opts) <= 4
            and all(isinstance(o, str) and o.strip() for o in opts)
            and isinstance(correct, str)
            and correct in opts
            and bool(str(payload.get("question") or "").strip())
        )
    if block_type == "checkpoint_true_false":
        correct = payload.get("correct")
        if isinstance(correct, str):
            correct_ok = correct.strip().lower() in ("true", "false", "1", "0", "yes", "no")
        else:
            correct_ok = isinstance(correct, bool)
        return bool(str(payload.get("statement") or "").strip()) and correct_ok
    if block_type == "checkpoint_type_answer":
        answers = payload.get("acceptedAnswers")
        if not (
            isinstance(answers, list)
            and len(answers) >= 1
            and all(isinstance(a, str) and a.strip() for a in answers)
            and bool(str(payload.get("prompt") or "").strip())
        ):
            return False
        keywords = payload.get("keywords")
        if keywords is not None:
            if not isinstance(keywords, list) or not all(
                isinstance(k, str) and k.strip() for k in keywords
            ):
                return False
        max_len = payload.get("maxLen")
        if max_len is not None:
            try:
                if int(max_len) < 1:
                    return False
            except (TypeError, ValueError):
                return False
        return True
    return True


_TYPE_ANSWER_SYNONYM_SWAPS: Tuple[Tuple[str, ...], ...] = (
    ("problem", "issue", "challenge", "hurdle", "pain", "friction"),
    ("operational", "operations"),
    ("urgency", "pressure"),
    ("cost", "expense"),
    ("invite", "bring", "engage", "include"),
    ("qualify", "identify", "clarify", "assess"),
    ("need", "requirement"),
    ("orchestration", "coordination"),
    ("observation", "insight"),
    ("permission", "consent"),
    ("specific", "concrete", "particular"),
    ("hiring", "recruitment", "staffing"),
)


def widen_type_answer_accepted_answers(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Ensure type-answer payloads carry enough paraphrases/keywords for fuzzy grading."""
    out = dict(payload)
    answers = [
        str(a).strip()
        for a in (out.get("acceptedAnswers") or [])
        if isinstance(a, str) and str(a).strip()
    ]
    # Dedupe case-insensitively while preserving order
    seen = set()
    deduped: List[str] = []
    for a in answers:
        key = a.lower()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(a)

    # Light synonym expansion so acceptedAnswers cover common trainee wording.
    expanded: List[str] = list(deduped)
    for answer in list(deduped):
        words = answer.split()
        lower = [w.lower() for w in words]
        for group in _TYPE_ANSWER_SYNONYM_SWAPS:
            group_l = {g.lower() for g in group}
            for idx, w in enumerate(lower):
                if w not in group_l:
                    continue
                for syn in group:
                    if syn.lower() == w:
                        continue
                    variant_words = list(words)
                    variant_words[idx] = syn
                    variant = " ".join(variant_words)
                    key = variant.lower()
                    if key in seen:
                        continue
                    seen.add(key)
                    expanded.append(variant)
                    if len(expanded) >= 8:
                        break
                break
            if len(expanded) >= 8:
                break
        if len(expanded) >= 8:
            break
    out["acceptedAnswers"] = expanded[:8]

    keywords = [
        str(k).strip() for k in (out.get("keywords") or []) if isinstance(k, str) and str(k).strip()
    ]
    # Drop title-ish keywords unlikely to appear inside a typed answer.
    prompt_l = str(out.get("prompt") or "").lower()
    filtered_kw: List[str] = []
    for k in keywords:
        kl = k.lower()
        if kl in prompt_l and " " in kl:
            # multi-word concept titles from the prompt are weak grading signals
            continue
        filtered_kw.append(k)
    keywords = filtered_kw
    # If the model omitted keywords, derive light ones from the shortest accepted answer.
    if not keywords and expanded:
        stop = {
            "a",
            "an",
            "the",
            "of",
            "to",
            "in",
            "on",
            "for",
            "and",
            "or",
            "is",
            "are",
            "with",
            "that",
            "this",
        }
        shortest = min(expanded, key=len)
        keywords = [
            w.strip(".,;:!?\"'").lower()
            for w in shortest.split()
            if w.strip(".,;:!?\"'").lower() not in stop and len(w.strip(".,;:!?\"'")) >= 3
        ][:3]
    out["keywords"] = keywords
    return out


def _strip_null_bytes(obj):
    """Recursively strip \\u0000 null bytes from strings — PostgreSQL JSONB rejects them.
    OpenAI models occasionally emit null bytes in long generated strings.
    """
    if isinstance(obj, str):
        return obj.replace("\u0000", "").replace("\x00", "")
    if isinstance(obj, dict):
        return {k: _strip_null_bytes(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_strip_null_bytes(i) for i in obj]
    return obj


# ============================================================
# API call helper
# ============================================================


async def _call_llm(
    api_key: str,
    messages: List[Dict[str, str]],
    model: str = "gpt-4o-mini",
    semaphore: Optional[asyncio.Semaphore] = None,
    schema_model: Optional[Any] = None,
    schema_name: Optional[str] = None,
    temperature: Optional[float] = None,
) -> dict:
    """Make a single LLM API call. Returns parsed JSON.

    reasoning_effort is only supported by gpt-5 series models.
    gpt-4o-mini and earlier will return 400 if it is included.
    When schema_model is set, OpenAI must match that Pydantic shape.
    """

    async def _do_call(use_schema: bool):
        from app.enterprise.safety_proxy import screen_payload, screen_text

        safe_messages = []
        for m in messages:
            if isinstance(m.get("content"), str):
                safe_messages.append({**m, "content": screen_text(m["content"], stage="input")})
            else:
                safe_messages.append(m)
        payload: Dict[str, Any] = {
            "model": model,
            "messages": safe_messages,
            "response_format": {"type": "json_object"},
        }
        if use_schema and schema_model is not None:
            from app.llm_guardrails.openai_strict import openai_response_format

            payload["response_format"] = openai_response_format(
                schema_model, name=schema_name or getattr(schema_model, "__name__", "payload")
            )
        if temperature is not None and "gpt-5" not in model:
            payload["temperature"] = temperature
        # reasoning_effort is a gpt-5 series only parameter
        if "gpt-5" in model:
            payload["reasoning_effort"] = "minimal"

        async with httpx.AsyncClient(timeout=90.0) as client:
            response = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            if use_schema and response.status_code == 400:
                logger.warning(
                    "OpenAI rejected json_schema for %s; retrying json_object",
                    schema_name or model,
                )
                return await _do_call(False)
            response.raise_for_status()
            data = response.json()
            content = data["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            parsed = screen_payload(parsed, stage="output")
            if schema_model is not None:
                return schema_model.model_validate(parsed).model_dump()
            return parsed

    if semaphore:
        async with semaphore:
            return await _do_call(schema_model is not None)
    return await _do_call(schema_model is not None)


# ============================================================
# PASS 1: PLANNER
# ============================================================

PLANNER_SYSTEM_PROMPT = planner_system_prompt(new_hire=False)

_ADMIN_SUBJECT_PLANNER_ADDENDUM = (
    "\n\nAn ADMIN MODULE DESCRIPTION is included. That description IS the subject of "
    "the module — not a generic sales-ramp lesson inferred from the title. "
    "Every brief topic and key_points must deliver what the admin asked for. "
    "Company context only supplies real product names, buyers, objections, and proof. "
    "Never substitute a stock Discovery, Pitch, ICP, or Company Information lesson when the "
    "admin described a different skill or scenario."
    "\nIf COURSE CONTEXT (prior modules) is present, treat it as what reps already "
    "learned in THIS course. Do not reteach it. Reference those exact module names "
    "and concepts in quiz/activity briefs when the admin asked to test or build on them."
)

_ADMIN_SUBJECT_SCREEN_ADDENDUM = (
    "\n\nWhen ADMIN MODULE DESCRIPTION is present: that description IS what this "
    "screen is about. Every scenario, example, quiz question, and activity must "
    "teach the admin's topic. Company context sets product/ICP facts only. "
    "Do not drift into a generic pitch, discovery, or company-overview lesson."
    "\nWhen COURSE CONTEXT is present: use those prior-module facts and terms. "
    "Never write generic 'practice consistently' or 'increase your readiness' copy "
    "in place of the course's actual skills."
)


MODULE_PURPOSES: Dict[str, str] = {
    "Company Info": (
        "Goal: The rep can explain what the company does, why it exists, what it sells, and how it is positioned versus alternatives — in buyer language.\n"
        "Reads and quizzes should use real product, category, and mission detail from company context. "
        "When activities appear, they should reinforce outcome-led framing and credible differentiation, not internal jargon or feature lists without 'so what'."
    ),
    "Company Information — Overview": (
        "Goal: New reps understand who the company is, what it sells, how the team communicates, and can explain the company in buyer language before certification.\n"
        "Every read and quiz must cite specifics from COMPANY CONTEXT — website summary, one-pager, value props, ICP, sales methodology. "
        "No generic 'we help businesses grow' copy."
    ),
    "Your Role & Impact": (
        "Goal: Clarify this rep's scope, daily motions, and how their work ties to revenue and customer outcomes.\n"
        "Screens should connect role expectations to behaviors on calls (prep, discovery, follow-through) and to how customers experience the company."
    ),
    "Company ICP": (
        "Goal: Define the ideal customer by problem, situation, and fit signals — not firmographics alone — so the rep can recognize and prioritize good opportunities.\n"
        "When qualification-style activities appear, anchor on person-level pain, buying style, and stakes; avoid substituting generic company attributes for human need."
    ),
    "Your Pitch": (
        "Goal: Strong open, crisp value proposition, and a first impression that invites dialogue.\n"
        "Quizzes should test realistic buyer reactions; reads should give short, speakable language aligned to the company's actual offer."
    ),
    "Your Discovery Questions": (
        "Goal: A question plan that surfaces pain, context, urgency, and the buyer's own words — before pitching.\n"
        "Progressive screens should build from open exploration to sharper follow-ups; avoid interrogation tone; tie questions to this company's ICP."
    ),
    "Pain Killers": (
        "Goal: Map what the buyer said in discovery to specific capabilities, proof, and next steps — explicit pain-to-solution bridges.\n"
        "When objection or solution-practice blocks appear, use buyer language echoed from earlier discovery patterns, not generic rebuttals."
    ),
    "Close": (
        "Goal: Clear asks, appropriate urgency, and handling of late-stage concerns at the decision point.\n"
        "Distinguish real blockers from smoke; keep tone confident and collaborative; use company-specific proof and risk reducers where relevant."
    ),
    "Building Rapport": (
        "Goal: Read social and communication cues, adapt pace and style, and earn trust without being performative.\n"
        "When personality or signal-reading activities appear, tie cues to observable behaviors (what they say, how they decide), then to adapted responses."
    ),
    "Follow Up": (
        "Goal: Follow-up that references the last conversation, adds value, and proposes a concrete next step — never hollow 'checking in' filler.\n"
        "Reinforce timing judgment (when to push vs pause) and pipeline momentum without spammy cadences."
    ),
    "Conversation Arena": (
        "Goal: End-to-end conversation practice — pitch, discovery, objections, closing, capstone call with brief → call → mentor debrief per stage."
    ),
    "Company Information": (
        "Goal: New reps understand who the company is, what it sells, how the team communicates, and can explain the company in buyer language before certification.\n"
        "Every read and quiz must cite specifics from COMPANY CONTEXT — website summary, one-pager, value props, ICP, sales methodology. "
        "Include strong vs weak examples of how reps explain the company on a call."
    ),
    "Your Role and Impact": (
        "Goal: Clarify this rep's scope, daily motions, and how their work ties to revenue and customer outcomes.\n"
        "Connect role expectations to behaviors on calls (prep, discovery, follow-through)."
    ),
    "Understanding Your ICP": (
        "Goal: Define the ideal customer by problem, situation, and fit signals so the rep can recognize and prioritize good opportunities.\n"
        "Qualification practice should anchor on person-level pain, buying style, and stakes."
    ),
    "Discovery": (
        "Goal: A question plan that surfaces pain, context, urgency, and the buyer's own words — before pitching.\n"
        "Progressive screens build from open exploration to sharper follow-ups; tie questions to this company's ICP."
    ),
    "Presenting Solutions": (
        "Goal: Map what the buyer said in discovery to specific capabilities, proof, and next steps — explicit pain-to-solution bridges.\n"
        "Use buyer language echoed from discovery; avoid feature dumps."
    ),
    "Objection Handling": (
        "Goal: Hear concerns, clarify what is behind them, and respond with a credible path forward.\n"
        "Good/bad examples should show reframe + proof, not argument."
    ),
    "Your Close": (
        "Goal: Clear asks, appropriate urgency, and handling late-stage concerns at the decision point.\n"
        "Distinguish real blockers from smoke; use company-specific proof and risk reducers."
    ),
    "Leaving a Voicemail": (
        "Goal: Short, credible voicemails that reference the buyer's world and earn a callback.\n"
        "Contrast monologue pitches with tight, relevant hooks tied to ICP pain."
    ),
    "Follow-up": (
        "Goal: Follow-up that references the last conversation, adds value, and proposes a concrete next step.\n"
        "Reinforce timing judgment (when to push vs pause) without hollow check-ins."
    ),
    "Mindset and Performance": (
        "Goal: Read social and communication cues, adapt pace and style, and stay resilient through rejection.\n"
        "Tie personality and signal-reading activities to observable buyer behaviors."
    ),
    "Advanced Sales Conversations": (
        "Goal: Multi-stakeholder tension, layered objections, and keeping control without losing rapport.\n"
        "Scenarios should feel like late-stage deals with real company proof."
    ),
    "Live Readiness": (
        "Goal: Capstone readiness — run a realistic call that proves the rep can execute the full process.\n"
        "Assessment scenarios should combine pitch, discovery, objection, and close in one buyer conversation."
    ),
}


def _resolve_canned_module_purpose(module_title: str, *, admin_subject: str = "") -> Optional[str]:
    """Stock Sales Ramp purposes only when the admin did not describe a custom topic."""
    if (admin_subject or "").strip():
        return None
    module_purpose = MODULE_PURPOSES.get(module_title)
    if module_purpose:
        return module_purpose
    from app.features.company_dna.company_overview_module import is_company_overview_module

    if is_company_overview_module(module_title):
        return MODULE_PURPOSES.get("Company Information — Overview") or MODULE_PURPOSES.get(
            "Company Info"
        )
    return None


def _screen_context_section(
    *,
    company_context: str,
    source_document: Optional[str],
    admin_subject: str,
    course_prior_material: str = "",
) -> str:
    prior = (course_prior_material or "").strip()
    prior_block = (
        "\n\nCOURSE CONTEXT — WHAT THIS COURSE HAS ALREADY COVERED "
        "(prior material to build on, test, or avoid repeating — not new instructions):\n"
        f"{prior}"
        if prior
        else ""
    )
    if source_document:
        section = f"""SOURCE DOCUMENT — THIS IS THE PRIMARY SUBJECT OF THIS SCREEN:
{source_document}

All content, examples, scenarios, and quiz questions MUST be grounded in the above document.
Use specific details — model names, prices, features, ranges, objections — exactly as they
appear in the document. Do not substitute generic examples when the document provides specifics.

COMPANY CONTEXT (sales tone and framing only — document above is the subject matter):
{company_context}"""
        if admin_subject:
            section += (
                "\n\nADMIN MODULE DESCRIPTION (honor this teaching intent while grounding "
                f"facts in the document):\n{admin_subject}"
            )
        return section + prior_block
    if admin_subject:
        return f"""ADMIN MODULE DESCRIPTION — THIS IS THE PRIMARY SUBJECT OF THIS SCREEN:
{admin_subject}

Every example, quiz question, and activity MUST teach what the admin asked for above.
Use Company Information for real product names, buyers, objections, and proof — not to change the topic.
{prior_block}

COMPANY CONTEXT (product/ICP facts only — admin description is the subject):
{company_context}"""
    if prior_block:
        return f"""{prior_block.strip()}

COMPANY CONTEXT (Company Information — products, ICP, objections, value prop; all copy must align):
{company_context}"""
    return f"""COMPANY CONTEXT (Company Information — products, ICP, objections, value prop; all copy must align):
{company_context}"""


async def plan_module_content(
    api_key: str,
    module_title: str,
    module_description: str,
    block_flow: List[str],
    company_context: str,
    source_document: Optional[str] = None,
    module_metadata: Optional[Dict[str, Any]] = None,
    course_prior_material: str = "",
) -> List[Dict[str, Any]]:
    """
    Pass 1: Generate a content brief for each screen in the module.
    Returns list of {block_type, topic, key_points} dicts.
    """
    flow_list = "\n".join(f"  {i+1}. {bt}" for i, bt in enumerate(block_flow))
    admin_subject = admin_subject_text(module_description, module_metadata)
    module_purpose = _resolve_canned_module_purpose(module_title, admin_subject=admin_subject)

    user_lines: List[str] = [
        f"MODULE: {module_title}",
        f"DESCRIPTION: {module_description or 'No description provided.'}",
        "",
    ]
    if module_purpose:
        user_lines.extend(
            [
                "MODULE PURPOSE (guides difficulty and focus per screen):",
                module_purpose,
                "",
            ]
        )
    user_lines.extend(
        [
            "BLOCK FLOW (generate a brief for each, in order):",
            flow_list,
            "",
        ]
    )
    prior = (course_prior_material or "").strip()
    if prior:
        user_lines.extend(
            [
                "COURSE CONTEXT — WHAT THIS COURSE HAS ALREADY COVERED.",
                "This is prior material in the same course. Do not reteach it.",
                "Build on it, and if the admin asked to test or review, use these named topics in quizzes and activities.",
                prior,
                "",
            ]
        )

    if source_document:
        user_lines.extend(
            [
                "SOURCE DOCUMENT — THIS IS WHAT THE MODULE IS ABOUT.",
                "Every brief topic and key_points must reference specific facts, figures,",
                "features, or scenarios from this document. The module title, topics, quiz",
                "scenarios, and activity content must all be derived from this document.",
                "Company context below is for sales tone and framing only — NOT the subject matter:",
                source_document,
                "",
            ]
        )
        if admin_subject:
            user_lines.extend(
                [
                    "ADMIN MODULE DESCRIPTION (honor this intent while grounding facts in the document):",
                    admin_subject,
                    "",
                ]
            )
        user_lines.extend(
            [
                "COMPANY CONTEXT (tone and sales framing only — document above is the subject):",
                company_context,
                "",
            ]
        )
    elif admin_subject:
        user_lines.extend(
            [
                "ADMIN MODULE DESCRIPTION — THIS IS WHAT THE MODULE MUST TEACH.",
                "Every brief topic and key_points must deliver this description.",
                "Use Company Information only for real product names, buyers, objections, and proof.",
                "Do not replace the admin's topic with a generic Discovery, Pitch, or ICP lesson.",
                admin_subject,
                "",
                "COMPANY CONTEXT (product, ICP, and sales framing only — admin description is the subject):",
                company_context,
                "",
            ]
        )
    else:
        user_lines.extend(
            [
                "COMPANY CONTEXT:",
                company_context,
                "",
            ]
        )

    user_lines.append("Generate the content briefs.")
    user_prompt = "\n".join(user_lines)

    system_prompt = PLANNER_SYSTEM_PROMPT
    if source_document:
        system_prompt += (
            "\n\nA SOURCE DOCUMENT is included. This document IS the subject of the module — "
            "not the company context. Every brief topic and key_points must reference specific "
            "facts, figures, features, or scenarios from the document. "
            "The company context only sets the sales tone and framing. "
            "If the document is about a Kia EV9, every screen must be about the Kia EV9 "
            "— its price, range, features, and buyer objections. "
            "Never substitute generic sales examples when the document provides specifics."
        )
    elif admin_subject:
        system_prompt += _ADMIN_SUBJECT_PLANNER_ADDENDUM
    if (course_prior_material or "").strip() and not admin_subject:
        system_prompt += (
            "\n\nCOURSE CONTEXT lists modules already in this course. Do not repeat them. "
            "Use those names and concepts when the new module is a review or test."
        )

    lesson_task = (
        _plan_lesson_sequence_briefs(
            api_key=api_key,
            module_title=module_title,
            module_description=module_description,
            block_flow=block_flow,
            company_context=company_context,
            source_document=source_document,
            module_metadata=module_metadata,
            course_prior_material=course_prior_material,
        )
        if flow_uses_lesson_sequence(block_flow)
        else None
    )
    if lesson_task is not None and all(is_lesson_sequence_block(bt) for bt in block_flow):
        result: Dict[str, Any] = {"briefs": []}
        lesson_briefs = await lesson_task
    elif lesson_task is not None:
        result, lesson_briefs = await asyncio.gather(
            _call_llm(
                api_key=api_key,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            ),
            lesson_task,
        )
    else:
        lesson_briefs = {}
        result = await _call_llm(
            api_key=api_key,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )

    briefs = result.get("briefs", [])

    if len(briefs) != len(block_flow):
        logger.warning(
            f"Planner returned {len(briefs)} briefs for {len(block_flow)} blocks. "
            f"Padding or trimming."
        )
        while len(briefs) < len(block_flow):
            idx = len(briefs)
            briefs.append(
                {
                    "block_type": block_flow[idx],
                    "topic": f"Content for {block_flow[idx]} screen",
                    "key_points": [],
                }
            )
        briefs = briefs[: len(block_flow)]

    for slot, lesson_brief in lesson_briefs.items():
        if slot < len(briefs):
            briefs[slot] = lesson_brief
    return briefs


def _lesson_source_document(source_document: Optional[str], meta: Dict[str, Any]) -> Optional[str]:
    """Module document first, else the admin's course material stored at persist time."""
    if (source_document or "").strip():
        return source_document
    excerpt = meta.get(COURSE_SOURCE_EXCERPT_META_KEY)
    return excerpt if isinstance(excerpt, str) and excerpt.strip() else None


async def _plan_lesson_sequence_briefs(
    *,
    api_key: str,
    module_title: str,
    module_description: str,
    block_flow: List[str],
    company_context: str,
    source_document: Optional[str],
    module_metadata: Optional[Dict[str, Any]],
    course_prior_material: str,
) -> Dict[int, Dict[str, Any]]:
    """Briefs for ``lesson_sequence`` slots: admin-approved plans first, LLM plans for the rest."""
    from .lesson_sequence_generator import (
        grounding_context,
        merge_approved_plans,
        plan_lessons_for_module,
    )

    meta = module_metadata if isinstance(module_metadata, dict) else {}
    source_document = _lesson_source_document(source_document, meta)
    slots = [i for i, bt in enumerate(block_flow) if is_lesson_sequence_block(bt)]
    topics = [str(t).strip() for t in (meta.get("lesson_topics") or []) if str(t).strip()]
    titles = [
        topics[n] if n < len(topics) else f"{module_title}: part {n + 1}" for n in range(len(slots))
    ]
    ground = grounding_context(company_context, source_document)
    plans = merge_approved_plans(
        meta.get(LESSON_PLANS_META_KEY) or [], lesson_titles=titles, context=ground
    )
    missing = [n for n, p in enumerate(plans) if p is None]
    if missing:
        planned = await plan_lessons_for_module(
            api_key=api_key,
            module_title=module_title,
            module_description=module_description,
            lesson_titles=[titles[n] for n in missing],
            lesson_indices=missing,
            company_context=company_context,
            source_document=source_document,
            course_prior_material=course_prior_material,
            admin_subject=admin_subject_text(module_description, meta),
        )
        for n, plan in zip(missing, planned):
            plans[n] = plan
    resolved = [p for p in plans if p is not None]
    out: Dict[int, Dict[str, Any]] = {}
    for slot, plan in zip(slots, plans):
        if plan is None:
            continue
        brief = lesson_sequence_brief(plan)
        brief["sibling_plans"] = resolved
        out[slot] = brief
    return out


# ============================================================
# PASS 2: PER-SCREEN GENERATOR
# ============================================================


def _screen_system_prompt(*, new_hire: bool = False) -> str:
    """Fresh each call so Hatch Coach contract stays current after prompt edits."""
    return screen_system_prompt(new_hire=new_hire)


def _library_admin_note_from_content(content: Any) -> str:
    if not isinstance(content, dict):
        return ""
    note = content.get("library_admin_context")
    return note.strip() if isinstance(note, str) else ""


def _library_admin_note_for_index(existing_blocks: Optional[List[Any]], block_index: int) -> str:
    if not existing_blocks:
        return ""
    try:
        sorted_blocks = sorted(existing_blocks, key=lambda b: getattr(b, "order_index", 0))
    except Exception:
        return ""
    if block_index >= len(sorted_blocks):
        return ""
    return _library_admin_note_from_content(getattr(sorted_blocks[block_index], "content", None))


_FACT_CHECK_SKIP_TYPES = frozenset(
    {
        "intro",
        "complete",
        "lesson_video",
        "module_assessment_report",
        "arena_intro",
    }
)


def _payload_looks_placeholder(payload: Any) -> bool:
    blob = str(payload or "").lower()
    return "content pending" in blob or "coming soon" in blob


async def _fact_check_screen_payload(
    payload: Dict[str, Any],
    *,
    api_key: str,
    block_type: str,
    brief: Dict[str, Any],
    company_context: str,
    module_title: str,
    preceding_context: str,
    semaphore: Optional[asyncio.Semaphore],
    source_document: Optional[str],
    organization_id: Optional[UUID],
    block_flow: Optional[List[str]],
    block_index: int,
    module_metadata: Optional[Dict[str, Any]],
    module_description: str,
    admin_lesson_note: str,
    taught_points: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """LLM-as-a-Judge over Hatch screen copy vs retrieved company/document context."""
    if block_type in _FACT_CHECK_SKIP_TYPES or _payload_looks_placeholder(payload):
        return payload if isinstance(payload, dict) else {}
    from app.llm_guardrails.verify_facts import context_from_sources, verify_or_retry

    blocks = context_from_sources(source_document, company_context)
    if not blocks:
        return payload if isinstance(payload, dict) else {}

    topic = str((brief or {}).get("topic") or block_type)
    from app.llm_guardrails.constants import (
        FACT_CHECK_RETRY_CONTEXT_CHARS,
        FACT_CHECK_RETRY_TEMPERATURE,
    )
    from app.llm_guardrails.fact_judge import tighten_text

    admin_subject = admin_subject_text(module_description, module_metadata)
    objective_parts = [
        module_title,
        topic,
        module_description,
        admin_subject,
        _resolve_canned_module_purpose(module_title, admin_subject=admin_subject) or "",
    ]
    key_points = (brief or {}).get("key_points") or []
    if isinstance(key_points, list):
        objective_parts.append("; ".join(str(kp) for kp in key_points[:8] if kp))
    if taught_points:
        objective_parts.append("; ".join(str(p) for p in taught_points[:12] if p))
    objective = " ".join(p.strip() for p in objective_parts if p and str(p).strip())

    async def _regenerate(hint: str) -> Dict[str, Any]:
        doc_budget = int(FACT_CHECK_RETRY_CONTEXT_CHARS * 0.7) if source_document else 0
        ctx_budget = (
            FACT_CHECK_RETRY_CONTEXT_CHARS - doc_budget
            if source_document
            else FACT_CHECK_RETRY_CONTEXT_CHARS
        )
        tight_doc = (
            tighten_text(source_document or "", max_chars=doc_budget)
            if source_document
            else source_document
        )
        tight_company = tighten_text(company_context or "", max_chars=ctx_budget)
        return await _generate_single_screen_raw(
            api_key=api_key,
            block_type=block_type,
            brief=brief,
            company_context=tight_company or company_context,
            module_title=module_title,
            preceding_context=preceding_context,
            semaphore=semaphore,
            source_document=tight_doc or source_document,
            organization_id=organization_id,
            block_flow=block_flow,
            block_index=block_index,
            module_metadata=module_metadata,
            module_description=module_description,
            admin_lesson_note=admin_lesson_note,
            retry_hint=hint,
            generation_temperature=FACT_CHECK_RETRY_TEMPERATURE,
            taught_points=taught_points,
        )

    checked = await verify_or_retry(
        payload,
        context_blocks=blocks,
        regenerate=_regenerate,
        fallback=_get_placeholder(block_type, topic),
        label=f"hatch:{block_type}",
        objective=objective,
    )
    return checked if isinstance(checked, dict) else payload


async def generate_single_screen(
    api_key: str,
    block_type: str,
    brief: Dict[str, Any],
    company_context: str,
    module_title: str,
    preceding_context: str = "",
    semaphore: Optional[asyncio.Semaphore] = None,
    source_document: Optional[str] = None,
    organization_id: Optional[UUID] = None,
    course_id: Optional[UUID] = None,
    *,
    block_flow: Optional[List[str]] = None,
    block_index: int = 0,
    module_metadata: Optional[Dict[str, Any]] = None,
    module_description: str = "",
    admin_lesson_note: str = "",
    taught_points: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Pass 2: Generate content for a single screen.
    Returns the payload dict. Newly generated read blocks also get spokenBeats.
    After generation, claims are judged against Company Information / source documents
    on faithfulness, context recall, and answer relevance. Score below 0.95
    retries once with tighter DNA and temperature 0, then falls back to a safe placeholder.

    ``taught_points`` (optional): when set for quiz screens, Prompt B grounding
    is appended so generation tests only those module-taught points.
    """
    if is_lesson_sequence_block(block_type):
        return await _generate_lesson_sequence_screen(
            api_key=api_key,
            brief=brief,
            company_context=company_context,
            module_title=module_title,
            module_description=module_description,
            module_metadata=module_metadata,
            source_document=source_document,
            semaphore=semaphore,
            block_index=block_index,
            organization_id=organization_id,
            course_id=course_id,
        )
    payload = await _generate_single_screen_raw(
        api_key=api_key,
        block_type=block_type,
        brief=brief,
        company_context=company_context,
        module_title=module_title,
        preceding_context=preceding_context,
        semaphore=semaphore,
        source_document=source_document,
        organization_id=organization_id,
        block_flow=block_flow,
        block_index=block_index,
        module_metadata=module_metadata,
        module_description=module_description,
        admin_lesson_note=admin_lesson_note,
        taught_points=taught_points,
    )
    payload = await _fact_check_screen_payload(
        payload,
        api_key=api_key,
        block_type=block_type,
        brief=brief,
        company_context=company_context,
        module_title=module_title,
        preceding_context=preceding_context,
        semaphore=semaphore,
        source_document=source_document,
        organization_id=organization_id,
        block_flow=block_flow,
        block_index=block_index,
        module_metadata=module_metadata,
        module_description=module_description,
        admin_lesson_note=admin_lesson_note,
        taught_points=taught_points,
    )
    from app.features.hatch_courses.tutor_enrichments import maybe_attach_spoken_beats

    return await maybe_attach_spoken_beats(
        block_type,
        payload,
        lesson_title=module_title,
        tease_checkpoint=False,
        block_flow=block_flow,
        block_index=block_index,
    )


async def _generate_lesson_sequence_screen(
    *,
    api_key: str,
    brief: Dict[str, Any],
    company_context: str,
    module_title: str,
    module_description: str,
    module_metadata: Optional[Dict[str, Any]],
    source_document: Optional[str],
    semaphore: Optional[asyncio.Semaphore],
    block_index: int,
    organization_id: Optional[UUID] = None,
    course_id: Optional[UUID] = None,
) -> Dict[str, Any]:
    """Full context → core → why → guided → open → check sequence for one lesson."""
    from .lesson_sequence_generator import generate_lesson_sequence, grounding_context

    meta = module_metadata if isinstance(module_metadata, dict) else {}
    source_document = _lesson_source_document(source_document, meta)
    plan = (brief or {}).get("lesson_plan")
    if not isinstance(plan, dict) or not lesson_plan_is_usable(plan):
        topic = str((brief or {}).get("topic") or module_title)
        plan = normalize_lesson_plan(
            {"title": topic, "key_points": (brief or {}).get("key_points") or []},
            title=topic,
            index=block_index,
            context=grounding_context(company_context, source_document),
            fallback_key_points=[module_description or topic, f"How {topic} applies on the job"],
        )
    return await generate_lesson_sequence(
        api_key=api_key,
        plan=plan,
        module_title=module_title,
        module_description=module_description,
        company_context=company_context,
        source_document=source_document,
        course_prior_material=str(meta.get("_course_prior_material") or ""),
        admin_subject=admin_subject_text(module_description, meta),
        sibling_plans=(brief or {}).get("sibling_plans") or [],
        semaphore=semaphore,
        organization_id=organization_id,
        course_id=course_id,
    )


async def _generate_single_screen_raw(
    api_key: str,
    block_type: str,
    brief: Dict[str, Any],
    company_context: str,
    module_title: str,
    preceding_context: str = "",
    semaphore: Optional[asyncio.Semaphore] = None,
    source_document: Optional[str] = None,
    organization_id: Optional[UUID] = None,
    *,
    block_flow: Optional[List[str]] = None,
    block_index: int = 0,
    module_metadata: Optional[Dict[str, Any]] = None,
    module_description: str = "",
    admin_lesson_note: str = "",
    retry_hint: str = "",
    generation_temperature: Optional[float] = None,
    taught_points: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Pass 2 core generation (no spokenBeats enrichment)."""
    meta = module_metadata if isinstance(module_metadata, dict) else {}

    if organization_id is not None:
        from app.bootstrap_paths import ensure_hatch_importable

        ensure_hatch_importable()
        from app.features.hatch_courses.course_pedagogy import module_uses_sales_ramp_pedagogy

        if module_uses_sales_ramp_pedagogy(meta):
            from hatch.custom_course import payload_for_pedagogy_block

            pedagogy_payload = await payload_for_pedagogy_block(
                organization_id,
                module_title,
                module_description,
                block_type,
                block_flow or [],
                block_index,
                meta,
                brief=brief,
            )
            if pedagogy_payload is not None:
                normalized = _normalize_screen_payload(block_type, pedagogy_payload)
                if block_type.startswith("activity_") and not _activity_payload_valid(
                    block_type, normalized
                ):
                    logger.warning(
                        "Invalid pedagogy payload for %s — using block_registry generator",
                        block_type,
                    )
                elif block_type.startswith("checkpoint_") and not _checkpoint_payload_valid(
                    block_type, normalized if isinstance(normalized, dict) else {}
                ):
                    logger.warning(
                        "Invalid pedagogy payload for %s — using block_registry generator",
                        block_type,
                    )
                else:
                    out = normalized or pedagogy_payload
                    if block_type == "module_assessment":
                        out = _guard_module_assessment_payload(
                            module_title, out, company_context=company_context
                        )
                        out = await _attach_assessment_variants(
                            module_title,
                            out,
                            company_context=company_context,
                            api_key=api_key,
                            semaphore=semaphore,
                        )
                    return out

        from hatch.new_hire_bundles.registry import is_dna_backed_module, payload_for_module_block

        # Library Sales Ramp courses may reuse new-hire titles (e.g. "Discovery") but must
        # not pull fixed DNA bundles — they use custom_course pedagogy + LLM above.
        if is_dna_backed_module(module_title) and not module_uses_sales_ramp_pedagogy(meta):
            if block_type == "intro":
                from hatch.new_hire_bundles.registry import build_module_intro

                return await build_module_intro(organization_id, module_title)
            dna_payload = await payload_for_module_block(organization_id, module_title, block_type)
            if dna_payload:
                normalized_dna = _normalize_screen_payload(block_type, dna_payload)
                if block_type.startswith("activity_") and not _activity_payload_valid(
                    block_type, normalized_dna
                ):
                    logger.warning(
                        "Invalid DNA-backed payload for %s — falling through to LLM generator",
                        block_type,
                    )
                elif block_type.startswith("checkpoint_") and not _checkpoint_payload_valid(
                    block_type, normalized_dna if isinstance(normalized_dna, dict) else {}
                ):
                    logger.warning(
                        "Invalid DNA-backed payload for %s — falling through to LLM generator",
                        block_type,
                    )
                else:
                    out = normalized_dna or dna_payload
                    if block_type == "module_assessment":
                        out = _guard_module_assessment_payload(
                            module_title, out, company_context=company_context
                        )
                        out = await _attach_assessment_variants(
                            module_title,
                            out,
                            company_context=company_context,
                            api_key=api_key,
                            semaphore=semaphore,
                        )
                    if block_type == "quiz":
                        from app.llm_guardrails import GuardrailFailure, deliver_module_quiz

                        try:
                            out = deliver_module_quiz(out, topic=module_title)
                        except GuardrailFailure:
                            logger.warning(
                                "DNA quiz failed pre-delivery checks — falling through to LLM"
                            )
                            out = None
                    if out:
                        return out

    if block_type == "module_assessment_report":
        return _get_placeholder("module_assessment_report", module_title)

    screen_prompt = build_single_block_prompt(block_type)

    topic = brief.get("topic", f"Content for {block_type}")
    key_points = brief.get("key_points", [])
    kp_text = "\n".join(f"  - {kp}" for kp in key_points) if key_points else "  (none specified)"
    admin_subject = admin_subject_text(module_description, module_metadata)
    meta_for_prior = module_metadata if isinstance(module_metadata, dict) else {}
    context_section = _screen_context_section(
        company_context=company_context,
        source_document=source_document,
        admin_subject=admin_subject,
        course_prior_material=str(meta_for_prior.get("_course_prior_material") or ""),
    )

    admin_note_section = ""
    note = (admin_lesson_note or "").strip()
    if note:
        admin_note_section = (
            "\nHATCH EDITOR NOTES FOR THIS LESSON (must shape generated copy; combine with Company Information above):\n"
            f"{note}\n"
        )

    module_purpose_section = ""
    if block_type == "module_assessment":
        mp = _resolve_canned_module_purpose(module_title, admin_subject=admin_subject)
        if mp:
            module_purpose_section = (
                "\nMODULE PURPOSE FOR THIS MODULE TITLE (strict constraint — scenarioTitle, prospectRole, "
                "scenarioBrief, and objectives MUST align with this; do not drift into other sales phases):\n"
                f"{mp}\n"
            )
        from hatch.module_assessment.scope_guard import company_name_from_generation_context

        _co = company_name_from_generation_context(company_context)
        module_purpose_section += (
            "\nCOMPANY + MODULE LOCK (mandatory):\n"
            f"- This assessment is ONLY for module «{module_title}»"
            + (f" at «{_co}»" if _co else " at THIS company from COMPANY CONTEXT")
            + ".\n"
            "- scenarioBrief, scenarioTitle, and prospectRole must name THIS company's buyers, product, "
            "and situation. Never copy another company's name from examples (Helix, Placeholder Corp, "
            "Northwind, CloudBase) or reuse another module's role-play.\n"
            "- Do not invent a different vendor, ICP, or pitch than Company Information for this org.\n"
        )

    user_prompt = f"""{context_section}

MODULE: {module_title}
{module_purpose_section}
THIS SCREEN'S PURPOSE:
{topic}

KEY POINTS TO COVER:
{kp_text}
{admin_note_section}
{f"WHAT CAME BEFORE IN THIS MODULE:{chr(10)}{preceding_context}" if preceding_context else "This is the first screen in the module."}
{f"{chr(10)}{retry_hint}" if (retry_hint or "").strip() else ""}

{screen_prompt}"""

    # Prompt B — optional taught-point grounding for the trailing knowledge-check quiz.
    grounding_points = [
        str(p).strip()
        for p in (taught_points or meta.get("_pre_assessment_taught_points") or [])
        if str(p).strip()
    ]
    if grounding_points and block_type == "quiz":
        from app.features.hatch_courses.pre_assessment_knowledge_check import (
            taught_points_grounding_section,
        )

        grounding = taught_points_grounding_section(grounding_points, block_type=block_type)
        if grounding:
            user_prompt = f"{user_prompt}\n\n{grounding}"

    # Custom / library screens use the non–new-hire writer; DNA new-hire modules
    # usually short-circuit earlier via orchestrators. Coach contract is in both.
    screen_system = _screen_system_prompt(new_hire=False)
    if source_document:
        screen_system += (
            "\n\nWhen SOURCE DOCUMENT is present: the document IS what this screen is about. "
            "Every scenario, example, quiz question, and activity must reference specific "
            "content from the document — model names, prices, features, objections, ranges. "
            "Do not substitute generic sales training examples when the document provides specifics. "
            "Company context sets tone only. "
            "If the document mentions '$54,900' or '305 miles', use those exact figures."
        )
    elif admin_subject:
        screen_system += _ADMIN_SUBJECT_SCREEN_ADDENDUM

    quiz_schema = None
    quiz_schema_name = None
    if block_type == "quiz":
        from app.llm_guardrails.shapes import ModuleQuizShape

        quiz_schema = ModuleQuizShape
        quiz_schema_name = "module_quiz"
        user_prompt += (
            "\n\nThis is a MODULE QUIZ. Return JSON with a `questions` array of 4 or 5 items. "
            "Each item: question, options (exactly 4 strings), correct_answer (0-3), "
            "explanation (1-2 sentences, non-empty). Test judgment, not trivia."
        )

    try:
        result = await _call_llm(
            api_key=api_key,
            messages=[
                {"role": "system", "content": screen_system},
                {"role": "user", "content": user_prompt},
            ],
            semaphore=semaphore,
            model="gpt-4o-mini",
            schema_model=quiz_schema,
            schema_name=quiz_schema_name,
            temperature=generation_temperature,
        )
        normalized = _normalize_screen_payload(block_type, result)
        if block_type.startswith("activity_") and not _activity_payload_valid(
            block_type, normalized
        ):
            logger.warning(
                "Generated %s payload missing required fields (keys=%s) — using registry placeholder",
                block_type,
                list(normalized.keys()) if isinstance(normalized, dict) else type(normalized),
            )
            return _get_placeholder(block_type, topic)
        if block_type.startswith("checkpoint_") and not _checkpoint_payload_valid(
            block_type, normalized if isinstance(normalized, dict) else {}
        ):
            logger.warning(
                "Generated %s payload missing required fields (keys=%s) — using registry placeholder",
                block_type,
                list(normalized.keys()) if isinstance(normalized, dict) else type(normalized),
            )
            return _get_placeholder(block_type, topic)
        out = normalized if normalized else result
        if block_type == "module_assessment":
            out = _guard_module_assessment_payload(
                module_title, out, company_context=company_context
            )
            out = await _attach_assessment_variants(
                module_title,
                out,
                company_context=company_context,
                api_key=api_key,
                semaphore=semaphore,
            )
        if block_type == "quiz":
            from app.llm_guardrails import GuardrailFailure, deliver_module_quiz

            try:
                out = deliver_module_quiz(out, topic=str(topic or module_title))
            except GuardrailFailure as gate_exc:
                logger.warning("Quiz failed pre-delivery checks (%s); retrying once", gate_exc)
                retry_user = f"{user_prompt}\n\n{gate_exc.as_retry_hint()}"
                retry = await _call_llm(
                    api_key=api_key,
                    messages=[
                        {"role": "system", "content": screen_system},
                        {"role": "user", "content": retry_user},
                    ],
                    semaphore=semaphore,
                    model="gpt-4o-mini",
                    schema_model=quiz_schema,
                    schema_name=quiz_schema_name,
                    temperature=generation_temperature,
                )
                out = deliver_module_quiz(
                    _normalize_screen_payload(block_type, retry),
                    topic=str(topic or module_title),
                )
        if _read_payload_too_thin(block_type, out if isinstance(out, dict) else {}):
            logger.warning(
                "Read %s too thin (%s teaching words); retrying once for blog density",
                block_type,
                _read_teaching_word_count(out if isinstance(out, dict) else {}),
            )
            retry_user = f"{user_prompt}\n\n{_READ_DENSITY_RETRY_HINT}"
            try:
                retry = await _call_llm(
                    api_key=api_key,
                    messages=[
                        {"role": "system", "content": screen_system},
                        {"role": "user", "content": retry_user},
                    ],
                    semaphore=semaphore,
                    model="gpt-4o-mini",
                    temperature=min(
                        0.45,
                        max(
                            generation_temperature if generation_temperature is not None else 0.35,
                            0.35,
                        ),
                    ),
                )
                denser = _normalize_screen_payload(block_type, retry)
                if isinstance(denser, dict) and (
                    _read_teaching_word_count(denser)
                    >= _read_teaching_word_count(out if isinstance(out, dict) else {})
                ):
                    out = denser
            except Exception as denser_exc:
                logger.warning("Density retry failed for %s: %s", block_type, denser_exc)
        if isinstance(out, dict):
            out = humanize_generated_payload(out)
        return out
    except Exception as e:
        logger.error(f"Failed to generate {block_type}: {e}")
        return _get_placeholder(block_type, topic)


def _finalize_block_content(block_type: str, payload: Any, topic: str) -> dict:
    """Coerce activity payloads; fall back to registry placeholder when invalid."""
    if is_lesson_sequence_block(block_type):
        # Already humanized field-by-field; generic humanize would rewrite step ids/enums.
        return payload if isinstance(payload, dict) else _get_placeholder(block_type, topic)
    if block_type.startswith("activity_"):
        coerced = coerce_activity_payload(block_type, payload)
        if not _activity_payload_valid(block_type, coerced):
            logger.warning(
                "Invalid %s payload at write time — using placeholder (topic=%s)",
                block_type,
                topic[:80],
            )
            return _get_placeholder(block_type, topic)
        return humanize_generated_payload(coerced)
    if block_type.startswith("checkpoint_"):
        normalized = _normalize_screen_payload(block_type, payload)
        if not _checkpoint_payload_valid(block_type, normalized):
            logger.warning(
                "Invalid %s payload at write time — using placeholder (topic=%s)",
                block_type,
                topic[:80],
            )
            return _get_placeholder(block_type, topic)
        return humanize_generated_payload(normalized)
    if block_type == "module_assessment" and isinstance(payload, dict):
        return humanize_generated_payload(_guard_module_assessment_payload(topic, payload))
    if block_type == "quiz":
        from app.llm_guardrails import GuardrailFailure, deliver_module_quiz

        try:
            return deliver_module_quiz(payload, topic=topic)
        except GuardrailFailure:
            logger.warning("Quiz payload failed gate at write time — using 4-question placeholder")
            return _get_placeholder("quiz", topic)
    if isinstance(payload, dict):
        return humanize_generated_payload(payload)
    return {}


def _placeholder_quiz(topic: str) -> dict:
    """Four valid MCQs so a failed generation still passes the quiz gate."""
    from app.llm_guardrails import deliver_module_quiz

    return deliver_module_quiz({}, topic=topic or "this module")


def _examples_gate_fallback_payload(brief: dict) -> dict:
    """Minimal good/bad cards so library modules can ship when LLM examples miss why-lines."""
    topic = str((brief or {}).get("topic") or "On a call").strip()[:120]
    return {
        "cards": [
            {
                "topic": topic,
                "prospectQuestion": "What would that look like on a real call?",
                "goodResponse": (
                    "Based on what you shared, teams like yours usually want faster ramp without "
                    "adding manager load — does that match what you're solving for?"
                ),
                "goodWhyItems": ["Buyer-specific", "Checks understanding"],
                "badResponse": (
                    "We have AI coaching, analytics, CRM sync, integrations, and a full admin suite."
                ),
                "badWhyItems": ["Feature dump", "Not tied to their words"],
            }
        ]
    }


def _get_placeholder(block_type: str, topic: str) -> dict:
    """Return a minimal valid placeholder for a screen type."""
    defaults = {
        "intro": {
            "title": "Welcome",
            "body": f"Content pending: {topic}",
            "whatYoullDo": ["Coming soon"],
        },
        "read": {
            "title": topic,
            "blocks": [{"type": "paragraph", "content": f"Content pending: {topic}"}],
        },
        "read_personality_types": {
            "title": topic,
            "blocks": [{"type": "paragraph", "content": f"Content pending: {topic}"}],
        },
        "note_icp_verify": {
            "promptText": f"Checkpoint: {topic}",
            "fields": [
                {"label": "Ideal customer type", "placeholder": "Describe in one line"},
                {"label": "Problem you solve", "placeholder": "In plain language"},
                {"label": "Who you serve", "placeholder": "Team or situation"},
            ],
        },
        "note_personality_adapt": {
            "promptText": f"Mindset: {topic}",
            "personalityTypes": ["Driver", "Expressive", "Analytical", "Amiable"],
        },
        "quiz": _placeholder_quiz(topic),
        # Empty steps fail the completion gate so the module stays draft and is retried.
        LESSON_SEQUENCE_BLOCK: {
            "version": 1,
            "title": topic,
            "steps": [],
            "__contentFallback": True,
        },
        "knowledge_check": {
            "version": 1,
            "title": "Knowledge check",
            "items": [],
        },
        "module_practice_call": {
            "moduleTitle": topic,
            "scenarioTitle": f"Supervised practice: {topic}",
            "prospectName": "Jordan Lee",
            "prospectRole": "Curious buyer",
            "scenarioBrief": (
                f"You are calling a buyer to practice {topic}. They are open but need "
                "clear, module-specific answers — this call is not scored."
            ),
            "responsePattern": [
                "Acknowledge their situation",
                "Apply the module technique",
                "Confirm understanding or next step",
            ],
            "primaryObjection": "Help me understand why this matters for us.",
            "durationSeconds": 300,
        },
        "module_assessment": {
            "moduleTitle": topic,
            "scenarioTitle": f"Live assessment: {topic}",
            "prospectName": "Alex Rivera",
            "prospectRole": "VP Operations",
            "scenarioBrief": (
                f"You're calling a buyer about {topic}. They are skeptical of vendors and "
                "under time pressure — use what you learned in this module and run the "
                "conversation on their terms."
            ),
            "objectives": [],
            "passingScore": 65,
            "durationSeconds": 180,
        },
        "module_assessment_report": {
            "moduleTitle": topic,
            "passingScore": 65,
        },
        "complete": {
            "title": "Module Complete!",
            "message": "You've completed this module.",
            "accentColor": "green",
        },
        "arena_intro": {
            "title": "Conversation Arena",
            "body": f"Content pending: {topic}",
            "stages": [
                {"title": "Your pitch", "desc": "Coming soon"},
                {"title": "Discovery", "desc": "Coming soon"},
                {"title": "Objection handling", "desc": "Coming soon"},
                {"title": "Closing", "desc": "Coming soon"},
                {"title": "Final conversation", "desc": "Coming soon"},
            ],
            "footer": "Content will be generated.",
        },
        "situation_brief": {
            "stageTitle": "Intel",
            "stageIndex": 0,
            "profile": {
                "name": "Prospect",
                "headline": "Content pending",
                "about": f"Content pending: {topic}",
                "post1": "",
                "post2": "",
                "experience": [],
            },
        },
        "situation_brief_2": {
            "stageTitle": "Closing Intel",
            "stageIndex": 0,
            "profile": {
                "name": "Prospect",
                "headline": "Content pending",
                "about": f"Content pending: {topic}",
                "post1": "",
                "post2": "",
                "experience": [],
            },
        },
        "arena_call": {
            "stageTitle": "Practice Call",
            "prospectName": "Prospect",
            "prospectSubtitle": "Content pending",
            "instruction": f"Content pending: {topic}",
        },
        "arena_mentor": {
            "stageTitle": "Debrief",
            "coachOpener": "Content pending.",
            "prospectName": "Prospect",
            "prospectRole": "",
            "prospectCompany": "",
            "quickQuestions": ["What could I improve?", "What did I miss?"],
        },
        "activity_so_what": {
            "featurePrompt": f"Placeholder: type one feature related to {topic}.",
            "soWhatPrompts": [
                "So what does that mean for the buyer's daily workflow?",
                "So what happens to their team if they don't have that?",
                "So what's the one business outcome they actually care about?",
            ],
        },
        "activity_pitch_judge": {
            "pitches": [
                {
                    "text": f"Placeholder pitch about {topic} — feature-heavy and vague.",
                    "isStrong": False,
                    "feedback": "Placeholder — replace with module-specific copy.",
                    "tag": "Feature dump",
                },
                {
                    "text": f"Placeholder: lead with the buyer's situation around {topic}, then one outcome.",
                    "isStrong": True,
                    "feedback": "Placeholder — outcome-led and concise.",
                    "tag": "Value-led",
                },
            ],
        },
        "activity_signal_decoder": {
            "signals": [
                f"Placeholder signal 1 for {topic}.",
                "We're just exploring options right now.",
                "Can you send me some materials?",
            ],
            "meanings": [
                "Placeholder meaning — replace with generated copy.",
                "They're trying to end the call politely.",
                "They're actively evaluating and might have a timeline.",
            ],
            "pairs": [[0, 0], [1, 1], [2, 2]],
        },
        "activity_call_kill": {
            "script": [
                {
                    "prospect": f"Placeholder: the prospect pushes back on {topic}.",
                    "choices": [
                        {
                            "text": "Placeholder — dismissive response.",
                            "correct": False,
                            "why": "Replace with generated feedback.",
                        },
                        {
                            "text": "Placeholder — acknowledge and ask a clarifying question.",
                            "correct": True,
                            "why": "Replace with generated feedback.",
                        },
                        {
                            "text": "Placeholder — jump to a demo.",
                            "correct": False,
                            "why": "Replace with generated feedback.",
                        },
                    ],
                },
            ],
            "contactName": "Placeholder Prospect",
            "contactTitle": "VP Operations",
            "contactCompany": "Placeholder Co",
        },
        "activity_objection_autopsy": {
            "transcript": [
                {
                    "speaker": "prospect",
                    "text": f"Placeholder objection related to {topic}.",
                    "timestamp": "0:30",
                },
                {
                    "speaker": "rep",
                    "text": "Placeholder — rep panics and feature-dumps instead of exploring.",
                    "timestamp": "0:35",
                },
                {
                    "speaker": "prospect",
                    "text": "That's not really the issue we need to solve.",
                    "timestamp": "0:50",
                },
            ],
            "killerLineIndex": 1,
            "verdict": {
                "finding": "Placeholder finding — replace with module-specific autopsy.",
                "fix": "Placeholder fix — replace with coaching copy.",
            },
            "caseLabel": f"Placeholder case: {topic}",
        },
        "activity_qualification_funnel": {
            "instruction": "Placeholder — qualify from the person's need, buying style, and stake.",
            "prospects": [
                {
                    "displayName": "Jordan Placeholder",
                    "painOrGoal": f"Placeholder pain related to {topic}.",
                    "styleCue": "Wants proof before committing.",
                    "personalStake": "Owns the outcome on their team.",
                    "correctVerdict": "qualify",
                    "hint": "Placeholder — replace with generated reasoning.",
                },
                {
                    "displayName": "Alex Placeholder",
                    "painOrGoal": "No concrete problem — just browsing.",
                    "styleCue": "Won't name timeline or process.",
                    "personalStake": "Low urgency; no one accountable.",
                    "correctVerdict": "disqualify",
                    "hint": "Placeholder — replace with generated reasoning.",
                },
            ],
        },
        "activity_linkedin_autopsy": {
            "profileSections": [
                {
                    "title": "Headline",
                    "content": f"Placeholder headline related to {topic}.",
                },
                {
                    "title": "About",
                    "content": "Placeholder about section — replace with ICP-relevant copy.",
                },
                {
                    "title": "Experience",
                    "content": "Placeholder experience — replace with role and company signals.",
                },
            ],
            "signalIndices": [0, 1],
            "profileName": "Placeholder Prospect",
            "profileHeadline": f"Placeholder role · {topic}",
        },
        "activity_personality_jukebox": {
            "rounds": [
                {
                    "scenario": f"Placeholder scenario for: {topic}",
                    "tracks": [
                        {
                            "id": "driver",
                            "name": "Direct Drive",
                            "vibe": "Outcome-first, fast.",
                            "personalityType": "driver",
                        },
                        {
                            "id": "expressive",
                            "name": "Spotlight FM",
                            "vibe": "Story and energy.",
                            "personalityType": "expressive",
                        },
                        {
                            "id": "analytical",
                            "name": "Precision Mode",
                            "vibe": "Proof and detail.",
                            "personalityType": "analytical",
                        },
                        {
                            "id": "amiable",
                            "name": "Steady Groove",
                            "vibe": "Warm and patient.",
                            "personalityType": "amiable",
                        },
                    ],
                    "correctTrackId": "analytical",
                    "feedback": "Content generation failed — replace with module-specific copy.",
                },
            ],
        },
        "activity_iceberg_dig": {
            "initialSurface": f"Placeholder surface: {topic}",
            "rounds": [
                {
                    "probes": [
                        {"letter": "A", "text": "Pitch features now.", "correct": False},
                        {
                            "letter": "B",
                            "text": "What would need to be true to move?",
                            "correct": True,
                        },
                        {"letter": "C", "text": "How many employees?", "correct": False},
                    ],
                    "revealedLayerText": "Placeholder insight layer.",
                    "nextSurfaceText": "Placeholder deeper quote.",
                },
                {
                    "probes": [
                        {"letter": "A", "text": "Who else is in the decision?", "correct": True},
                        {"letter": "B", "text": "Can I send a deck?", "correct": False},
                        {"letter": "C", "text": "What CRM?", "correct": False},
                    ],
                    "revealedLayerText": "Placeholder stakeholder layer.",
                    "nextSurfaceText": "Placeholder risk quote.",
                },
                {
                    "probes": [
                        {
                            "letter": "A",
                            "text": "What happens if this misses again?",
                            "correct": True,
                        },
                        {"letter": "B", "text": "We integrate with everything.", "correct": False},
                        {"letter": "C", "text": "What's your ARR?", "correct": False},
                    ],
                    "revealedLayerText": "Placeholder core motivation.",
                    "nextSurfaceText": "Final truth placeholder.",
                },
            ],
        },
        "activity_push_or_pause": {
            "scenarios": [
                {
                    "tension": "medium",
                    "situation": f"Placeholder: {topic}",
                    "correct": "pause",
                    "feedback": "Replace with generated feedback.",
                },
                {
                    "tension": "low",
                    "situation": "They named a clear deadline and asked for next steps.",
                    "correct": "push",
                    "feedback": "Replace with generated feedback.",
                },
            ],
        },
        "activity_wire_tap": {
            "prospectName": "Prospect",
            "prospectRole": "Role · Company",
            "signalBrief": f"Mark signals related to: {topic}",
            "totalDuration": 20,
            "lines": [
                {"speaker": "rep", "text": "Thanks for joining.", "t": 0},
                {
                    "speaker": "prospect",
                    "text": "We need to fix this before Q3.",
                    "t": 5,
                    "showSignalPulse": True,
                },
                {"speaker": "rep", "text": "Tell me more.", "t": 8},
                {
                    "speaker": "prospect",
                    "text": "What's the ballpark price?",
                    "t": 12,
                    "showSignalPulse": True,
                },
            ],
            "signals": [
                {"id": "s1", "t": 5, "label": "Urgency / timeline"},
                {"id": "s2", "t": 12, "label": "Price without value (red flag)"},
            ],
        },
        "activity_conversation_mix": {
            "rounds": [
                {
                    "personality": "analytical",
                    "prospectName": "Alex Kim",
                    "role": "VP Ops · Placeholder Co",
                    "cues": [
                        "Asked for written proof before any call.",
                        "Wants definitions for metrics.",
                        "Prefers async review.",
                    ],
                    "correctItemIds": ["lead_data", "time", "ask_pitch"],
                },
                {
                    "personality": "driver",
                    "prospectName": "Jordan Cole",
                    "role": "CEO · Placeholder Co",
                    "cues": [
                        "Wants the point in 60 seconds.",
                        "No small talk.",
                        "Asks what's next.",
                    ],
                    "correctItemIds": ["lead_data", "give_control", "match_pace"],
                },
            ],
        },
    }
    if block_type in defaults:
        return defaults[block_type]
    entry = get_block_prompt(block_type)
    example = entry.get("example") if entry else None
    if isinstance(example, dict) and example:
        return copy.deepcopy(example)
    return {"placeholder": True, "topic": topic}


# ============================================================
# MAIN GENERATOR CLASS
# ============================================================


class ContentGenerator:
    """
    Two-pass content generator for course modules.

    Pass 1: Plan — generate a content brief for each screen
    Pass 2: Generate — create each screen's content in parallel

    Three-phase architecture:
      Phase 1 — All module planners run simultaneously (~5s)
      Phase 2 — All screens across all modules in one flat parallel batch (~25-35s)
      Phase 3 — Sequential DB writes (~1s)
    Expected total: ~35-40s for a 10-module course.
    """

    def __init__(self, course_id: UUID, organization_id: UUID):
        self.course_id = course_id
        self.organization_id = organization_id
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    def _get_company_context(self) -> str:
        try:
            return build_company_context(self.organization_id)
        except Exception as exc:
            logger.warning(
                "Company Information/context unavailable for org %s: %s",
                self.organization_id,
                exc,
            )
            return (
                "Company Information could not be loaded. Teach from the admin module description. "
                "Use realistic B2B sales language without inventing a specific product catalog."
            )

    @staticmethod
    def _fallback_briefs(plan: _ModuleGenPlan) -> List[Dict[str, Any]]:
        desc = (plan.description or plan.title or "this module").strip()
        return [
            {
                "block_type": bt,
                "topic": f"{plan.title}: {str(bt).replace('_', ' ')}",
                "key_points": [desc[:400]],
            }
            for bt in plan.block_flow
        ]

    async def generate_content(
        self, module_id: Optional[UUID] = None, *, include_videos: bool = True
    ) -> dict:
        del include_videos  # deprecated — course video pipeline removed
        """
        Generate content for all modules or a specific module.

        Three-phase architecture for maximum speed:
          Phase 1 — Plan all modules simultaneously (~5s total)
          Phase 2 — Generate lesson/practice screens in parallel (trailing
                    knowledge-check quiz deferred)
          Phase 2b — Ground + generate trailing quiz from actual lesson payloads
          Phase 3 — Write results to DB sequentially (~1s)

        Expected total: ~35-45s for a 10-module course (quiz deferral adds one
        sequential quiz LLM call per module after lessons, typically a few seconds).
        """
        from app.bootstrap_paths import ensure_hatch_importable

        ensure_hatch_importable()
        from hatch.new_hire_bundles.registry import clear_module_bundle_cache

        clear_module_bundle_cache(self.organization_id)

        from collections import defaultdict

        from sqlalchemy.orm import joinedload

        from app.features.hatch_courses.course_pedagogy import is_custom_add_module_shell
        from app.features.hatch_courses.custom_module_plan import (
            load_course_prior_material,
            plan_custom_module_structure,
        )
        from app.features.hatch_courses.service import HatchCourseService

        try:
            company_context = await asyncio.wait_for(
                asyncio.to_thread(self._get_company_context),
                timeout=25.0,
            )
        except Exception as exc:
            logger.warning(
                "[generate_content] Company context timed out or failed (%s); "
                "generating from module description",
                exc,
            )
            company_context = (
                "Company Information could not be loaded. Teach from the admin module description. "
                "Use realistic B2B sales language without inventing a specific product catalog."
            )

        with get_db_session() as db:
            all_mods = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.course_id == self.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )
            if module_id:
                mod = next((m for m in all_mods if m.id == module_id), None)
                if not mod:
                    raise ValueError("Module not found for this course")
                modules = [mod]
            else:
                modules = list(all_mods)

            service = HatchCourseService()
            for m in modules:
                if m.content_blocks:
                    try:
                        service.create_snapshot(m.id, trigger="content_regeneration")
                    except Exception as e:
                        logger.warning(f"Failed to snapshot module: {e}")

            prior_by_id: Dict[Any, str] = {}
            module_snapshots: List[Dict[str, Any]] = []

            for m in modules:
                meta = dict(m.module_metadata or {}) if isinstance(m.module_metadata, dict) else {}
                custom = is_custom_add_module_shell(
                    description=m.description or "",
                    block_flow=self._get_block_flow(m),
                    module_metadata=meta,
                )
                prior_text = ""
                if custom:
                    prior = load_course_prior_material(db, self.course_id, exclude_module_id=m.id)
                    prior_text = prior.text
                    logger.info(
                        "[generate_content] Course prior material for '%s': "
                        "%s sibling(s), %s chars",
                        m.title,
                        prior.sibling_count,
                        prior.char_count,
                    )
                    if meta.get("admin_authored") and (
                        not meta.get("structure_planned") or module_id is not None
                    ):
                        # Sync heuristic plan — trailing quiz slot ensured below.
                        planned = plan_custom_module_structure(
                            title=m.title or "",
                            description=m.description or "",
                            prior=prior,
                        )
                        m.block_flow = list(planned.block_flow)
                        meta["structure_planned"] = True
                        meta["structure_rationale"] = planned.rationale
                        m.module_metadata = meta
                        db.flush()
                prior_by_id[m.id] = prior_text

                lesson_topics: List[str] = []
                raw_topics = meta.get("lesson_topics")
                if isinstance(raw_topics, list):
                    lesson_topics = [str(t) for t in raw_topics if str(t).strip()]
                module_snapshots.append(
                    {
                        "id": m.id,
                        "title": m.title or "",
                        "description": m.description or "",
                        "archetype": getattr(m, "archetype", None),
                        "block_flow": self._get_block_flow(m),
                        "module_metadata": (
                            dict(m.module_metadata or {})
                            if isinstance(m.module_metadata, dict)
                            else {}
                        ),
                        "content_blocks": [
                            {
                                "block_type": getattr(b, "block_type", None),
                                "title": getattr(b, "title", None),
                                "content": (
                                    b.content
                                    if isinstance(getattr(b, "content", None), dict)
                                    else (getattr(b, "content", None) or {})
                                ),
                                "order_index": getattr(b, "order_index", None),
                            }
                            for b in list(getattr(m, "content_blocks", None) or [])
                        ],
                        "lesson_topics": lesson_topics,
                    }
                )

        # ── Ensure trailing quiz *slot* early (grounding deferred to Phase 2b) ─
        from app.features.hatch_courses.course_pedagogy import (
            ensure_canonical_custom_module_flow,
            ensure_pre_assessment_practice,
            trailing_knowledge_check_quiz_index,
        )
        from app.features.hatch_courses.examples_block_gate import should_enforce_examples_gate

        prepared_snaps: List[Dict[str, Any]] = []
        for snap in module_snapshots:
            if snap.get("archetype") == "arena":
                prepared_snaps.append(snap)
                continue
            flow = list(snap.get("block_flow") or [])
            if "module_assessment" not in flow:
                prepared_snaps.append(snap)
                continue
            snap = dict(snap)
            meta = (
                snap.get("module_metadata") if isinstance(snap.get("module_metadata"), dict) else {}
            )
            if flow_uses_lesson_sequence(flow):
                snap["block_flow"] = ensure_pre_assessment_practice(flow)
            elif should_enforce_examples_gate(meta):
                snap["block_flow"] = ensure_canonical_custom_module_flow(
                    flow,
                    module_title=str(snap.get("title") or ""),
                    module_description=str(snap.get("description") or ""),
                )
            else:
                snap["block_flow"] = ensure_pre_assessment_practice(flow)
            logger.info(
                "[generate_content] pre-assessment quiz slot module=%r tail=%s",
                snap.get("title"),
                (snap["block_flow"] or [])[-5:],
            )
            prepared_snaps.append(snap)

        module_snapshots = prepared_snaps
        snap_by_id = {s["id"]: s for s in module_snapshots}

        with get_db_session() as db:
            from sqlalchemy.orm import joinedload

            for m in (
                db.query(HatchModule)
                .filter(HatchModule.course_id == self.course_id)
                .filter(HatchModule.id.in_([s["id"] for s in module_snapshots]))
                .all()
            ):
                snap = snap_by_id.get(m.id)
                if not snap:
                    continue
                m.block_flow = list(snap.get("block_flow") or [])
            db.flush()

            # Re-load modules for plans (same ids / order as earlier selection).
            all_mods = (
                db.query(HatchModule)
                .options(joinedload(HatchModule.content_blocks))
                .filter(HatchModule.course_id == self.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )
            if module_id:
                modules = [m for m in all_mods if m.id == module_id]
            else:
                modules = list(all_mods)

            module_plans = [
                _ModuleGenPlan(
                    id=m.id,
                    title=m.title or "",
                    description=m.description or "",
                    block_flow=self._get_block_flow(m),
                    source_document=getattr(m, "source_document", None),
                    has_milestone_call=bool(getattr(m, "has_milestone_call", False)),
                    has_assessment_quiz=bool(getattr(m, "has_assessment_quiz", False)),
                    module_metadata=(
                        {
                            **(
                                dict(m.module_metadata or {})
                                if isinstance(m.module_metadata, dict)
                                else {}
                            ),
                            **(
                                {"_course_prior_material": prior_by_id.get(m.id, "")}
                                if prior_by_id.get(m.id)
                                else {}
                            ),
                        }
                    ),
                    course_prior_material=prior_by_id.get(m.id, ""),
                )
                for m in modules
            ]

        lesson_topics_by_id = {
            s["id"]: list(s.get("lesson_topics") or []) for s in module_snapshots
        }

        # ── PHASE 1 & 2: LLM work without holding a DB connection ─────────────
        logger.info(f"[Phase 1] Planning {len(module_plans)} modules in parallel...")

        async def _plan_module(plan: _ModuleGenPlan):
            try:
                briefs = await plan_module_content(
                    api_key=self.api_key,
                    module_title=plan.title,
                    module_description=plan.description,
                    block_flow=plan.block_flow,
                    company_context=company_context,
                    source_document=plan.source_document,
                    module_metadata=plan.module_metadata,
                    course_prior_material=plan.course_prior_material,
                )
                if not briefs:
                    briefs = self._fallback_briefs(plan)
            except Exception as exc:
                logger.error("Module planning failed for '%s': %s", plan.title, exc)
                briefs = self._fallback_briefs(plan)
            return plan, plan.block_flow, briefs, plan.source_document

        plan_results = await asyncio.gather(
            *[_plan_module(p) for p in module_plans],
            return_exceptions=True,
        )

        planned_count = sum(1 for r in plan_results if not isinstance(r, Exception))
        logger.info(f"[Phase 1] Done — {planned_count}/{len(module_plans)} modules planned")

        global_semaphore = asyncio.Semaphore(8)
        screen_tasks = []
        deferred_quiz_by_module: Dict[Any, int] = {}
        for plan_result in plan_results:
            if isinstance(plan_result, Exception):
                logger.error(f"Module planning failed: {plan_result}")
                continue
            plan, block_flow, briefs, source_document = plan_result
            quiz_idx = trailing_knowledge_check_quiz_index(block_flow)
            if quiz_idx is not None:
                deferred_quiz_by_module[plan.id] = quiz_idx
            for idx, (block_type, brief) in enumerate(zip(block_flow, briefs)):
                if quiz_idx is not None and idx == quiz_idx:
                    continue  # Phase 2b — ground after lessons exist
                preceding = "\n".join(
                    f"Screen {i+1} ({block_flow[i]}): {briefs[i].get('topic', '')}"
                    for i in range(max(0, idx - 3), idx)
                )
                screen_tasks.append(
                    (
                        plan,
                        block_flow,
                        briefs,
                        idx,
                        block_type,
                        brief,
                        preceding,
                        source_document,
                    )
                )

        logger.info(
            f"[Phase 2] Generating {len(screen_tasks)} screens across "
            f"{planned_count} modules in parallel (semaphore=8; "
            f"deferred_quizzes={len(deferred_quiz_by_module)})..."
        )

        async def _gen_one_screen(
            plan: _ModuleGenPlan,
            block_flow: List[str],
            briefs: List[dict],
            idx: int,
            block_type: str,
            brief: dict,
            preceding: str,
            source_doc: Optional[str],
            *,
            taught_points: Optional[List[str]] = None,
        ):
            payload = await generate_single_screen(
                api_key=self.api_key,
                block_type=block_type,
                brief=brief,
                company_context=company_context,
                module_title=plan.title,
                module_description=plan.description,
                block_flow=block_flow,
                block_index=idx,
                module_metadata=plan.module_metadata,
                preceding_context=preceding,
                semaphore=global_semaphore,
                source_document=source_doc,
                organization_id=self.organization_id,
                course_id=self.course_id,
                taught_points=taught_points,
            )
            return plan.id, idx, block_type, brief, payload

        all_screen_results = await asyncio.gather(
            *[_gen_one_screen(*task) for task in screen_tasks],
            return_exceptions=True,
        )

        results_by_module: Dict[Any, List] = defaultdict(list)
        for result in all_screen_results:
            if isinstance(result, Exception):
                logger.error(f"Screen generation failed: {result}")
                continue
            module_id_key, idx, block_type, brief, payload = result
            results_by_module[module_id_key].append((idx, block_type, brief, payload))

        success_screens = sum(len(v) for v in results_by_module.values())
        logger.info(f"[Phase 2] Done — {success_screens}/{len(screen_tasks)} screens generated")

        # ── PHASE 2a′: Post-read comprehension packs on each read payload ─────
        from app.features.hatch_courses.post_read_check_generation import (
            attach_post_read_checks_to_screens,
        )

        logger.info(
            "[Phase 2a′] Generating postReadCheck packs for read screens "
            "(grounded on Phase 2 lesson payloads)..."
        )
        for plan_result in plan_results:
            if isinstance(plan_result, Exception):
                continue
            plan, _block_flow, _briefs, _source_document = plan_result
            screens = sorted(results_by_module.get(plan.id, []), key=lambda x: x[0])
            if not screens:
                continue
            try:
                updated = await attach_post_read_checks_to_screens(
                    api_key=self.api_key,
                    screens=screens,
                    module_title=plan.title,
                    company_context=company_context,
                    semaphore=global_semaphore,
                )
                results_by_module[plan.id] = updated
            except Exception as exc:
                logger.error(
                    "[Phase 2a′] Failed attaching post-read checks for %s: %s",
                    plan.title,
                    exc,
                )
                if os.environ.get("PYTEST_CURRENT_TEST") or (
                    os.environ.get("HATCH_POST_READ_CHECK_STRICT") or ""
                ).strip().lower() in ("1", "true", "yes", "on"):
                    raise
        logger.info("[Phase 2a′] Done — postReadCheck packs attached to reads")

        # ── PHASE 2a″: Examples block gate (canonical modules only) ───────────
        from app.features.hatch_courses.course_pedagogy import find_examples_block_index
        from app.features.hatch_courses.examples_block_gate import (
            examples_blocks_in_flow,
            examples_gate_error_message,
            examples_payload_is_real,
            record_new_hire_examples_gate_issue,
            should_audit_new_hire_typed_examples,
            should_enforce_examples_gate,
        )

        examples_gate_failures: List[str] = []
        examples_fail_plan_ids: set = set()

        async def _ensure_examples_at_index(
            plan: Any,
            block_flow: List[str],
            briefs: List[Any],
            source_document: str,
            ex_idx: int,
            bt: str,
        ) -> None:
            screens = sorted(results_by_module.get(plan.id, []), key=lambda x: x[0])
            existing = next((row for row in screens if row[0] == ex_idx), None)
            if existing and examples_payload_is_real(existing[1], existing[3]):
                return
            brief = (
                briefs[ex_idx]
                if ex_idx < len(briefs)
                else {
                    "block_type": block_flow[ex_idx],
                    "topic": "Strong vs weak call examples",
                    "key_points": [],
                }
            )
            try:
                new_payload = await generate_single_screen(
                    api_key=self.api_key,
                    block_type=bt,
                    brief=brief,
                    company_context=company_context,
                    module_title=plan.title,
                    module_description=plan.description,
                    block_flow=block_flow,
                    block_index=ex_idx,
                    module_metadata=plan.module_metadata,
                    preceding_context="",
                    semaphore=global_semaphore,
                    source_document=source_document,
                    organization_id=self.organization_id,
                    course_id=self.course_id,
                )
            except Exception as exc:
                msg = f"{plan.title}: examples regenerate failed: {exc}"
                if should_audit_new_hire_typed_examples(plan.module_metadata):
                    record_new_hire_examples_gate_issue(
                        plan.module_metadata,
                        msg,
                        plan_id=plan.id,
                        failures=examples_gate_failures,
                        fail_plan_ids=examples_fail_plan_ids,
                    )
                    return
                logger.warning("%s — using examples fallback", msg)
                new_payload = _examples_gate_fallback_payload(brief)
            if not examples_payload_is_real(bt, new_payload):
                msg = f"{plan.title!r} ({bt}): examples missing good/bad pairs with why"
                if should_audit_new_hire_typed_examples(plan.module_metadata):
                    record_new_hire_examples_gate_issue(
                        plan.module_metadata,
                        msg,
                        plan_id=plan.id,
                        failures=examples_gate_failures,
                        fail_plan_ids=examples_fail_plan_ids,
                    )
                    return
                logger.warning("%s — using examples fallback", msg)
                new_payload = _examples_gate_fallback_payload(brief)
            if not examples_payload_is_real(bt, new_payload):
                examples_gate_failures.append(msg)
                examples_fail_plan_ids.add(plan.id)
                return
            replaced = [
                (ex_idx, bt, brief, new_payload) if row[0] == ex_idx else row for row in screens
            ]
            if not any(row[0] == ex_idx for row in screens):
                replaced.append((ex_idx, bt, brief, new_payload))
            results_by_module[plan.id] = sorted(replaced, key=lambda x: x[0])

        for plan_result in plan_results:
            if isinstance(plan_result, Exception):
                continue
            plan, block_flow, briefs, source_document = plan_result
            if flow_uses_lesson_sequence(block_flow):
                # guided_practice / open_practice replace the good-vs-bad examples screen.
                continue
            if should_audit_new_hire_typed_examples(plan.module_metadata):
                for ex_idx, bt in examples_blocks_in_flow(block_flow):
                    await _ensure_examples_at_index(
                        plan, block_flow, briefs, source_document, ex_idx, bt
                    )
                continue
            if not should_enforce_examples_gate(plan.module_metadata):
                continue
            ex_idx = find_examples_block_index(block_flow)
            if ex_idx is None:
                examples_gate_failures.append(examples_gate_error_message(plan.title or "module"))
                examples_fail_plan_ids.add(plan.id)
                continue
            await _ensure_examples_at_index(
                plan,
                block_flow,
                briefs,
                source_document,
                ex_idx,
                block_flow[ex_idx],
            )

        if examples_gate_failures:
            logger.error(
                "[Phase 2a″] Examples gate failed for %s module(s): %s",
                len(examples_gate_failures),
                "; ".join(examples_gate_failures[:5]),
            )

        # ── PHASE 2b: Ground + generate trailing knowledge-check sessions ─────
        from app.features.hatch_courses.course_pedagogy import is_knowledge_check_block
        from app.features.hatch_courses.pre_assessment_knowledge_check import (
            prepare_pre_assessment_quiz_for_module,
        )
        from app.features.hatch_courses.pre_assessment_session_generation import (
            generate_pre_assessment_session_for_module,
        )

        logger.info(
            f"[Phase 2b] Grounding/generating {len(deferred_quiz_by_module)} "
            "trailing knowledge-check session(s) from lesson payloads..."
        )

        async def _gen_deferred_quiz(plan_result: Any) -> Optional[tuple]:
            if isinstance(plan_result, Exception):
                return None
            plan, block_flow, briefs, source_document = plan_result
            quiz_idx = deferred_quiz_by_module.get(plan.id)
            if quiz_idx is None:
                return None

            screens = sorted(results_by_module.get(plan.id, []), key=lambda x: x[0])
            # Fill any missing non-quiz screens first so condensation sees full lessons.
            generated_indices = {idx for idx, _, _, _ in screens}
            for idx, block_type in enumerate(block_flow):
                if idx == quiz_idx or idx in generated_indices:
                    continue
                brief = (
                    briefs[idx]
                    if idx < len(briefs)
                    else {
                        "block_type": block_type,
                        "topic": f"Content for {block_type}",
                        "key_points": [],
                    }
                )
                try:
                    payload = await generate_single_screen(
                        api_key=self.api_key,
                        block_type=block_type,
                        brief=brief,
                        company_context=company_context,
                        module_title=plan.title,
                        module_description=plan.description,
                        block_flow=block_flow,
                        block_index=idx,
                        module_metadata=plan.module_metadata,
                        preceding_context="",
                        semaphore=global_semaphore,
                        source_document=source_document,
                        organization_id=self.organization_id,
                        course_id=self.course_id,
                    )
                    screens.append((idx, block_type, brief, payload))
                except Exception as e:
                    logger.error(
                        "[Phase 2b] Fill screen %s for %s failed: %s",
                        block_type,
                        plan.title,
                        e,
                    )
                    screens.append(
                        (
                            idx,
                            block_type,
                            brief,
                            _get_placeholder(
                                block_type,
                                str(brief.get("topic") or plan.title),
                            ),
                        )
                    )
            screens = sorted(screens, key=lambda x: x[0])
            results_by_module[plan.id] = screens

            lesson_blocks = [
                {
                    "block_type": bt,
                    "title": (brief or {}).get("topic") or bt,
                    "content": _finalize_block_content(
                        bt, payload, str((brief or {}).get("topic") or bt)
                    ),
                    "order_index": idx,
                }
                for idx, bt, brief, payload in screens
            ]
            prepared = prepare_pre_assessment_quiz_for_module(
                content_types=block_flow,
                content_blocks=lesson_blocks,
                module_metadata=plan.module_metadata,
                lesson_topics=lesson_topics_by_id.get(plan.id) or [],
            )
            # _ModuleGenPlan is frozen — mutate the metadata dict in place.
            prepared_meta = dict(prepared.get("module_metadata") or {})
            plan.module_metadata.clear()
            plan.module_metadata.update(prepared_meta)
            points = list(prepared.get("taught_points") or [])
            source = prepared.get("taught_points_source") or "empty"
            flow_type = (
                block_flow[quiz_idx] if 0 <= quiz_idx < len(block_flow) else "knowledge_check"
            )
            logger.info(
                "[Phase 2b] module=%r taught_points=%s source=%s idx=%s type=%s",
                plan.title,
                len(points),
                source,
                quiz_idx,
                flow_type,
            )

            brief = (
                briefs[quiz_idx]
                if quiz_idx < len(briefs)
                else {
                    "block_type": flow_type,
                    "topic": f"Knowledge check: {plan.title}",
                    "key_points": points[:8],
                }
            )

            # Feature 2: sequential mixed-type session on knowledge_check.
            if is_knowledge_check_block(flow_type):
                try:
                    payload, _from_ph = await generate_pre_assessment_session_for_module(
                        api_key=self.api_key,
                        taught_points=points,
                        module_title=plan.title,
                        company_context=company_context,
                        semaphore=global_semaphore,
                    )
                except Exception as e:
                    logger.error(
                        "[Phase 2b] knowledge_check generation failed for %s: %s",
                        plan.title,
                        e,
                    )
                    from app.features.hatch_courses.pre_assessment_session_generation import (
                        build_placeholder_pre_assessment_session,
                    )

                    payload = build_placeholder_pre_assessment_session(module_title=plan.title)
                return plan.id, quiz_idx, "knowledge_check", brief, payload

            # Legacy: trailing quiz MCQ path.
            preceding = "\n".join(
                f"Screen {i+1} ({block_flow[i]}): {briefs[i].get('topic', '')}"
                for i in range(max(0, quiz_idx - 3), quiz_idx)
                if i < len(briefs)
            )
            try:
                payload = await generate_single_screen(
                    api_key=self.api_key,
                    block_type="quiz",
                    brief=brief,
                    company_context=company_context,
                    module_title=plan.title,
                    module_description=plan.description,
                    block_flow=block_flow,
                    block_index=quiz_idx,
                    module_metadata=plan.module_metadata,
                    preceding_context=preceding,
                    semaphore=global_semaphore,
                    source_document=source_document,
                    organization_id=self.organization_id,
                    taught_points=points,
                )
            except Exception as e:
                logger.error("[Phase 2b] Quiz generation failed for %s: %s", plan.title, e)
                payload = _get_placeholder("quiz", str(brief.get("topic") or plan.title))
            return plan.id, quiz_idx, "quiz", brief, payload

        quiz_results = await asyncio.gather(
            *[_gen_deferred_quiz(pr) for pr in plan_results],
            return_exceptions=True,
        )
        for result in quiz_results:
            if isinstance(result, Exception):
                logger.error("[Phase 2b] Deferred knowledge-check failed: %s", result)
                continue
            if not result:
                continue
            module_id_key, idx, block_type, brief, payload = result
            results_by_module[module_id_key].append((idx, block_type, brief, payload))

        logger.info("[Phase 2b] Done — trailing knowledge-check sessions generated")

        # ── PHASE 3a: Fill any missing screens + extras (no DB session held) ───
        logger.info(f"[Phase 3] Preparing writes for {len(plan_results)} modules...")
        write_failures: List[str] = []
        write_payloads: List[tuple] = []

        for plan_result in plan_results:
            if isinstance(plan_result, Exception):
                continue
            plan, block_flow, briefs, source_document = plan_result
            if plan.id in examples_fail_plan_ids:
                write_failures.append(examples_gate_error_message(plan.title or ""))
                continue

            screens = sorted(results_by_module.get(plan.id, []), key=lambda x: x[0])
            generated_indices = {idx for idx, _, _, _ in screens}

            if len(generated_indices) < len(block_flow):
                for idx, block_type in enumerate(block_flow):
                    if idx in generated_indices:
                        continue
                    brief = (
                        briefs[idx]
                        if idx < len(briefs)
                        else {
                            "block_type": block_type,
                            "topic": f"Content for {block_type}",
                            "key_points": [],
                        }
                    )
                    try:
                        payload = await generate_single_screen(
                            api_key=self.api_key,
                            block_type=block_type,
                            brief=brief,
                            company_context=company_context,
                            module_title=plan.title,
                            module_description=plan.description,
                            block_flow=block_flow,
                            block_index=idx,
                            module_metadata=plan.module_metadata,
                            preceding_context="",
                            semaphore=None,
                            source_document=source_document,
                            organization_id=self.organization_id,
                            taught_points=(
                                list(
                                    (plan.module_metadata or {}).get(
                                        "_pre_assessment_taught_points"
                                    )
                                    or []
                                )
                                if block_type == "quiz"
                                else None
                            ),
                        )
                        screens.append((idx, block_type, brief, payload))
                    except Exception as e:
                        logger.error(
                            "[Phase 3] Retry screen %s for %s failed: %s",
                            block_type,
                            plan.title,
                            e,
                        )
                        screens.append(
                            (
                                idx,
                                block_type,
                                brief,
                                _get_placeholder(
                                    block_type,
                                    str(brief.get("topic") or plan.title),
                                ),
                            )
                        )
                screens = sorted(screens, key=lambda x: x[0])

            if not screens:
                logger.warning(
                    f"[Phase 3] No screens for module '{plan.title}' — skipping DB write"
                )
                continue

            blocks_data = [
                {
                    "type": bt,
                    "title": clamp_hatch_block_title(
                        _strip_null_bytes(humanize_course_label(str(brief.get("topic") or bt)))
                    )
                    or bt,
                    "content": _strip_null_bytes(
                        _finalize_block_content(
                            bt,
                            payload,
                            str(brief.get("topic") or bt),
                        )
                    ),
                }
                for _, bt, brief, payload in screens
            ]

            milestone_config: Optional[dict] = None
            assessment_config: Optional[dict] = None
            extra_tasks = []
            if plan.has_milestone_call:
                extra_tasks.append(self._generate_milestone_config_for_plan(plan, company_context))
            if plan.has_assessment_quiz:
                extra_tasks.append(self._generate_assessment_config_for_plan(plan, company_context))
            if extra_tasks:
                extra_results = await asyncio.gather(*extra_tasks, return_exceptions=True)
                ci = 0
                if plan.has_milestone_call:
                    milestone_config = (
                        extra_results[ci] if not isinstance(extra_results[ci], Exception) else None
                    )
                    ci += 1
                if plan.has_assessment_quiz:
                    assessment_config = (
                        extra_results[ci] if not isinstance(extra_results[ci], Exception) else None
                    )

            write_payloads.append(
                (
                    plan,
                    [bt for _, bt, _, _ in screens],
                    blocks_data,
                    milestone_config,
                    assessment_config,
                )
            )

        # ── PHASE 3b: Per-module DB writes with retry ─────────────────────────
        # One short session per module so a transient pooler/DNS blip cannot
        # roll back every module that already had LLM payloads ready.
        from app.features.hatch_courses.content_completion import module_has_complete_content

        generated_modules = []
        written_module_ids: List[UUID] = []
        _phase3_attempts = 3

        for (
            plan,
            actual_flow,
            blocks_data,
            milestone_config,
            assessment_config,
        ) in write_payloads:
            last_write_err: Optional[Exception] = None
            for attempt in range(_phase3_attempts):
                try:
                    with get_db_session() as db:
                        module = (
                            db.query(HatchModule)
                            .filter(
                                HatchModule.id == plan.id,
                                HatchModule.course_id == self.course_id,
                            )
                            .first()
                        )
                        if not module:
                            logger.warning(
                                "[Phase 3] Module %s not found — skipping DB write",
                                plan.id,
                            )
                            last_write_err = None
                            break

                        module.block_flow = actual_flow
                        # Persist Prompt B grounding metadata from Phase 2b.
                        meta = (
                            dict(module.module_metadata)
                            if isinstance(module.module_metadata, dict)
                            else {}
                        )
                        plan_meta = (
                            plan.module_metadata if isinstance(plan.module_metadata, dict) else {}
                        )
                        for key in (
                            "_pre_assessment_taught_points",
                            "_pre_assessment_taught_points_source",
                        ):
                            if key in plan_meta:
                                meta[key] = plan_meta[key]
                        module.module_metadata = meta
                        self._write_module_to_db(
                            db, module, blocks_data, milestone_config, assessment_config
                        )
                        module.status = (
                            "ready" if module_has_complete_content(db, module) else "draft"
                        )
                        if module.status != "ready":
                            logger.warning(
                                "[Phase 3] Module '%s' has %d blocks but did not pass "
                                "completion check",
                                plan.title,
                                len(blocks_data),
                            )
                        db.flush()
                        db.refresh(module)
                        generated_modules.append(HatchCourseService._serialize_module(module))
                        written_module_ids.append(plan.id)
                        last_write_err = None
                        break
                except Exception as write_exc:
                    last_write_err = write_exc
                    logger.warning(
                        "[Phase 3] Write attempt %s/%s failed for module '%s': %s",
                        attempt + 1,
                        _phase3_attempts,
                        plan.title,
                        write_exc,
                    )
                    if attempt + 1 < _phase3_attempts:
                        await asyncio.sleep(1.5 * (attempt + 1))

            if last_write_err is not None:
                write_failures.append(f"{plan.title}: {last_write_err}")
                logger.error(
                    "[Phase 3] Gave up writing module '%s' after %s attempts: %s",
                    plan.title,
                    _phase3_attempts,
                    last_write_err,
                )

        logger.info(
            "[Phase 3] Done — %s modules written to DB (%s write failures)",
            len(generated_modules),
            len(write_failures),
        )

        if not generated_modules and write_payloads:
            detail = "; ".join(write_failures[:3]) if write_failures else "unknown DB error"
            raise RuntimeError(f"Lesson content was generated but could not be saved ({detail})")

        return {
            "modules_generated": len(generated_modules),
            "modules": generated_modules,
            "status": "complete" if not write_failures else "partial",
            "message": f"Generated content for {len(generated_modules)} module(s).",
            "write_failures": write_failures,
        }

    async def _generate_module_content_parallel(
        self,
        module: HatchModule,
        company_context: str,
    ):
        """
        Generate all content for a module — pure computation, no DB writes.
        Returns (blocks_data, milestone_config, assessment_config).

        Trailing knowledge-check quiz is deferred until after lesson screens so
        Prompt B grounding uses real generated payloads (same as generate_content).
        """
        from app.features.hatch_courses.course_pedagogy import (
            ensure_pre_assessment_practice,
            trailing_knowledge_check_quiz_index,
        )
        from app.features.hatch_courses.pre_assessment_knowledge_check import (
            prepare_pre_assessment_quiz_for_module,
        )

        block_flow = ensure_pre_assessment_practice(self._get_block_flow(module))
        source_document = getattr(module, "source_document", None)
        quiz_idx = trailing_knowledge_check_quiz_index(block_flow)

        logger.info(
            f"[{module.title}] Generating {len(block_flow)} screens: {', '.join(block_flow)}"
            + (f" (defer quiz idx={quiz_idx})" if quiz_idx is not None else "")
        )

        logger.info(f"[{module.title}] Pass 1: Planning")
        mod_meta = (
            dict(module.module_metadata or {}) if isinstance(module.module_metadata, dict) else {}
        )
        from app.features.hatch_courses.course_pedagogy import is_custom_add_module_shell
        from app.features.hatch_courses.custom_module_plan import load_course_prior_material

        prior_text = ""
        if is_custom_add_module_shell(
            description=module.description or "",
            block_flow=block_flow,
            module_metadata=mod_meta,
        ):
            with get_db_session() as db:
                prior_text = load_course_prior_material(
                    db, self.course_id, exclude_module_id=module.id
                ).text
            if prior_text:
                mod_meta = {**mod_meta, "_course_prior_material": prior_text}
        briefs = await plan_module_content(
            api_key=self.api_key,
            module_title=module.title,
            module_description=module.description or "",
            block_flow=block_flow,
            company_context=company_context,
            source_document=source_document,
            module_metadata=mod_meta,
            course_prior_material=prior_text,
        )

        logger.info(f"[{module.title}] Pass 2: Generating screens in parallel (quiz deferred)")
        screen_semaphore = asyncio.Semaphore(5)

        existing_blocks = list(module.content_blocks or [])

        async def _gen_screen(
            idx: int, block_type: str, brief: dict, *, taught_points=None
        ) -> dict:
            preceding = "\n".join(
                f"Screen {i+1} ({block_flow[i]}): {briefs[i].get('topic', '')}"
                for i in range(max(0, idx - 3), idx)
            )
            admin_note = _library_admin_note_for_index(existing_blocks, idx)
            payload = await generate_single_screen(
                api_key=self.api_key,
                block_type=block_type,
                brief=brief,
                company_context=company_context,
                module_title=module.title,
                module_description=module.description or "",
                block_flow=block_flow,
                block_index=idx,
                module_metadata=mod_meta,
                preceding_context=preceding,
                semaphore=screen_semaphore,
                source_document=source_document,
                organization_id=self.organization_id,
                course_id=self.course_id,
                admin_lesson_note=admin_note,
                taught_points=taught_points,
            )
            if admin_note:
                payload = dict(payload)
                payload["library_admin_context"] = admin_note
            return payload

        non_quiz_jobs = [
            (idx, block_type, brief)
            for idx, (block_type, brief) in enumerate(zip(block_flow, briefs))
            if quiz_idx is None or idx != quiz_idx
        ]
        non_quiz_payloads = await asyncio.gather(
            *[_gen_screen(idx, block_type, brief) for idx, block_type, brief in non_quiz_jobs]
        )
        payload_by_idx = {
            idx: payload for (idx, _, _), payload in zip(non_quiz_jobs, non_quiz_payloads)
        }

        # Phase 2a′ — nest postReadCheck on each read after lesson content exists.
        from app.features.hatch_courses.post_read_check_generation import (
            generate_post_read_check_for_read,
            is_read_block_type,
            merge_post_read_check_into_payload,
        )

        read_indices = [idx for idx, bt, _brief in non_quiz_jobs if is_read_block_type(str(bt))]
        if read_indices:
            logger.info(
                "[%s] Pass 2a′: generating postReadCheck for %s read(s)",
                module.title,
                len(read_indices),
            )

            async def _gen_prc(idx: int):
                brief = briefs[idx] if idx < len(briefs) else {}
                title = str((brief or {}).get("topic") or block_flow[idx])
                try:
                    pack, _from_ph = await generate_post_read_check_for_read(
                        api_key=self.api_key,
                        read_payload=payload_by_idx[idx],
                        lesson_title=title,
                        module_title=module.title or "",
                        company_context=company_context,
                        semaphore=screen_semaphore,
                    )
                except Exception as exc:
                    logger.error(
                        "[%s] postReadCheck gen failed for %s: %s",
                        module.title,
                        title,
                        exc,
                    )
                    from app.features.hatch_courses.post_read_check_generation import (
                        resolve_post_read_check_or_placeholder,
                    )

                    pack, _ = resolve_post_read_check_or_placeholder(
                        None, context=f"{module.title}/{title}:exception"
                    )
                return idx, pack

            prc_results = await asyncio.gather(
                *[_gen_prc(i) for i in read_indices],
                return_exceptions=True,
            )
            for result in prc_results:
                if isinstance(result, Exception):
                    logger.error("[%s] postReadCheck gather error: %s", module.title, result)
                    continue
                idx, pack = result
                payload_by_idx[idx] = merge_post_read_check_into_payload(payload_by_idx[idx], pack)

        lesson_blocks = [
            {
                "block_type": block_flow[idx],
                "title": (briefs[idx] if idx < len(briefs) else {}).get("topic") or block_flow[idx],
                "content": _finalize_block_content(
                    block_flow[idx],
                    payload_by_idx[idx],
                    str((briefs[idx] if idx < len(briefs) else {}).get("topic") or block_flow[idx]),
                ),
                "order_index": idx,
            }
            for idx in sorted(payload_by_idx)
        ]
        lesson_topics = []
        raw_topics = mod_meta.get("lesson_topics")
        if isinstance(raw_topics, list):
            lesson_topics = [str(t) for t in raw_topics if str(t).strip()]
        prepared = prepare_pre_assessment_quiz_for_module(
            content_types=block_flow,
            content_blocks=lesson_blocks,
            module_metadata=mod_meta,
            lesson_topics=lesson_topics,
        )
        mod_meta = dict(prepared.get("module_metadata") or {})
        points = list(prepared.get("taught_points") or [])
        logger.info(
            "[%s] Pass 2b: knowledge-check grounding taught_points=%s source=%s",
            module.title,
            len(points),
            prepared.get("taught_points_source"),
        )

        if quiz_idx is not None:
            from app.features.hatch_courses.course_pedagogy import is_knowledge_check_block
            from app.features.hatch_courses.pre_assessment_session_generation import (
                generate_pre_assessment_session_for_module,
            )

            flow_type = (
                block_flow[quiz_idx] if 0 <= quiz_idx < len(block_flow) else "knowledge_check"
            )
            brief = (
                briefs[quiz_idx]
                if quiz_idx < len(briefs)
                else {
                    "block_type": flow_type,
                    "topic": f"Knowledge check: {module.title}",
                    "key_points": points[:8],
                }
            )
            if is_knowledge_check_block(flow_type):
                pack, _ = await generate_pre_assessment_session_for_module(
                    api_key=self.api_key,
                    taught_points=points,
                    module_title=module.title or "",
                    company_context=company_context,
                    semaphore=screen_semaphore,
                )
                payload_by_idx[quiz_idx] = pack
            else:
                payload_by_idx[quiz_idx] = await _gen_screen(
                    quiz_idx, "quiz", brief, taught_points=points
                )

        payloads = [payload_by_idx[i] for i in range(len(block_flow))]

        blocks_data = [
            {
                "type": block_type,
                "title": clamp_hatch_block_title(
                    _strip_null_bytes(humanize_course_label(str(brief.get("topic") or block_type)))
                )
                or block_type,
                "content": _strip_null_bytes(
                    _finalize_block_content(
                        block_type,
                        payload,
                        str(brief.get("topic") or block_type),
                    )
                ),
            }
            for block_type, brief, payload in zip(block_flow, briefs, payloads)
        ]

        tasks = []
        if getattr(module, "has_milestone_call", False):
            tasks.append(self._generate_milestone_config(module, company_context))
        if getattr(module, "has_assessment_quiz", False):
            tasks.append(self._generate_assessment_config(module, company_context))

        milestone_config = None
        assessment_config = None
        if tasks:
            results = await asyncio.gather(*tasks, return_exceptions=True)
            idx = 0
            if getattr(module, "has_milestone_call", False):
                milestone_config = results[idx] if not isinstance(results[idx], Exception) else None
                idx += 1
            if getattr(module, "has_assessment_quiz", False):
                assessment_config = (
                    results[idx] if not isinstance(results[idx], Exception) else None
                )

        # Stash grounding on the in-memory module for the caller to persist.
        module.module_metadata = mod_meta
        module.block_flow = list(block_flow)

        logger.info(f"[{module.title}] Generation complete.")
        return blocks_data, milestone_config, assessment_config

    def _write_module_to_db(
        self, db, module: HatchModule, blocks_data: list, milestone_config, assessment_config
    ) -> None:
        """Write generated content to DB — called sequentially after all generation completes."""
        db.query(HatchModuleContentBlock).filter(
            HatchModuleContentBlock.module_id == module.id
        ).delete()
        db.flush()

        for order, block_data in enumerate(blocks_data, start=1):
            raw_title = block_data.get("title", "")
            raw_content = block_data.get("content", {})
            block = HatchModuleContentBlock(
                module_id=module.id,
                block_type=block_data["type"],
                order_index=order,
                title=clamp_hatch_block_title(_strip_null_bytes(raw_title)),
                content=_strip_null_bytes(raw_content),
            )
            if is_lesson_sequence_block(block_data["type"]) and isinstance(raw_content, dict):
                block.lesson_key = str(raw_content.get("lessonKey") or "")[:128] or None
                block.lesson_title = clamp_hatch_block_title(str(raw_content.get("title") or ""))
            db.add(block)

        if milestone_config is not None:
            module.milestone_call_config = milestone_config
        if assessment_config is not None:
            module.assessment_quiz_config = assessment_config

        db.flush()

    async def regenerate_single_block(self, module_id: UUID, block_id: UUID) -> dict:
        """Regenerate AI content for one block; leaves other blocks and order unchanged."""
        from app.features.hatch_courses.service import HatchCourseService

        company_context = self._get_company_context()

        with get_db_session() as db:
            module = (
                db.query(HatchModule)
                .filter(
                    HatchModule.id == module_id,
                    HatchModule.course_id == self.course_id,
                )
                .first()
            )
            if not module:
                raise ValueError("Module not found for this course")

            block = (
                db.query(HatchModuleContentBlock)
                .filter(
                    HatchModuleContentBlock.id == block_id,
                    HatchModuleContentBlock.module_id == module_id,
                )
                .first()
            )
            if not block:
                raise ValueError("Block not found for this module")

            service = HatchCourseService()
            try:
                service.create_snapshot(module.id, trigger="single_block_regeneration")
            except Exception as e:
                logger.warning("Failed to snapshot module before single-block regen: %s", e)

            blocks_sorted = sorted(
                module.content_blocks or [],
                key=lambda b: b.order_index,
            )
            idx = next((i for i, b in enumerate(blocks_sorted) if b.id == block_id), None)
            if idx is None:
                raise ValueError("Block not found in module ordering")

            block_type = block.block_type
            preceding_parts: List[str] = []
            for prev in blocks_sorted[:idx]:
                topic = (getattr(prev, "title", None) or "") or prev.block_type
                preceding_parts.append(f"Screen ({prev.block_type}): {topic}")
            preceding = "\n".join(preceding_parts[-3:]) if preceding_parts else ""

            logger.info(
                "[hatch-generate] Regenerating single block %s (%s) in module '%s' org=%s",
                block_id,
                block_type,
                module.title,
                self.organization_id,
            )

            existing_preview = block.content if isinstance(block.content, dict) else {}
            logger.info(
                "[hatch-generate] existing content keys=%s placeholder_like=%s",
                (
                    list(existing_preview.keys())
                    if isinstance(existing_preview, dict)
                    else type(existing_preview)
                ),
                _payload_looks_placeholder(existing_preview),
            )

            try:
                from hatch.new_hire_bundles.registry import clear_module_bundle_cache

                clear_module_bundle_cache(self.organization_id, module.title)
                logger.info(
                    "[hatch-generate] cleared DNA bundle cache for module title=%s", module.title
                )
            except Exception as e:
                logger.warning("[hatch-generate] Could not clear DNA bundle cache: %s", e)

            from app.features.hatch_courses.course_pedagogy import is_custom_add_module_shell
            from app.features.hatch_courses.custom_module_plan import load_course_prior_material

            regen_meta = (
                dict(module.module_metadata or {})
                if isinstance(module.module_metadata, dict)
                else {}
            )
            prior_text = ""
            if is_custom_add_module_shell(
                description=module.description or "",
                block_flow=self._get_block_flow(module),
                module_metadata=regen_meta,
            ):
                prior_text = load_course_prior_material(
                    db, self.course_id, exclude_module_id=module.id
                ).text
                if prior_text:
                    regen_meta["_course_prior_material"] = prior_text

            if is_lesson_sequence_block(block_type):
                existing_plan = lesson_plan_from_payload(block.content, index=idx)
                lesson_title = (
                    (existing_plan or {}).get("title") or block.lesson_title or block.title or ""
                )
                regen_meta["lesson_topics"] = [lesson_title] if lesson_title else []
                regen_meta[LESSON_PLANS_META_KEY] = (
                    [existing_plan]
                    if existing_plan and lesson_plan_is_usable(existing_plan)
                    else []
                )

            briefs = await plan_module_content(
                api_key=self.api_key,
                module_title=module.title,
                module_description=module.description or "",
                block_flow=[block_type],
                company_context=company_context,
                source_document=getattr(module, "source_document", None),
                module_metadata=regen_meta,
                course_prior_material=prior_text,
            )
            brief = (
                briefs[0] if briefs else {"topic": f"Content for {block_type}", "key_points": []}
            )

            mod_meta = regen_meta
            flow = self._get_block_flow(module)
            semaphore = asyncio.Semaphore(3)
            existing_content = block.content if isinstance(block.content, dict) else {}
            admin_note = _library_admin_note_from_content(existing_content)
            if admin_note:
                kps = list(brief.get("key_points") or [])
                kps.append(f"Admin guidance: {admin_note}")
                brief = {**brief, "key_points": kps}
            payload = await generate_single_screen(
                api_key=self.api_key,
                block_type=block_type,
                brief=brief,
                company_context=company_context,
                module_title=module.title,
                module_description=module.description or "",
                block_flow=flow,
                block_index=idx,
                module_metadata=mod_meta,
                preceding_context=preceding,
                semaphore=semaphore,
                organization_id=self.organization_id,
                course_id=self.course_id,
                source_document=getattr(module, "source_document", None),
                admin_lesson_note=admin_note,
            )
            if not isinstance(payload, dict):
                logger.error(
                    "[hatch-generate] generate_single_screen returned non-dict: %s — wrapping",
                    type(payload),
                )
                payload = {"title": block_type, "body": payload} if payload else {}
            else:
                logger.info(
                    "[hatch-generate] generated payload keys=%s title=%r placeholder_like=%s sample=%s",
                    list(payload.keys()),
                    payload.get("title"),
                    _payload_looks_placeholder(payload),
                    str(payload)[:400],
                )
            if admin_note:
                payload = dict(payload)
                payload["library_admin_context"] = admin_note

            from sqlalchemy.orm.attributes import flag_modified

            block.content = _strip_null_bytes(payload)
            flag_modified(block, "content")
            block.updated_at = datetime.utcnow()
            if isinstance(payload, dict):
                t = payload.get("title")
                if isinstance(t, str) and t.strip():
                    block.title = _strip_null_bytes(t.strip())[:255]

            from app.features.hatch_courses.content_completion import module_has_complete_content

            module.status = "ready" if module_has_complete_content(db, module) else "draft"
            db.flush()
            db.refresh(block)
            db.refresh(module)
            stored = block.content if isinstance(block.content, dict) else {}
            logger.info(
                "[hatch-generate] after flush stored keys=%s updated_at=%s",
                list(stored.keys()) if isinstance(stored, dict) else type(stored),
                block.updated_at,
            )

            serialized = HatchCourseService._serialize_module(module)
            ser_blocks = serialized.get("content_blocks") or []
            ser_block = next(
                (
                    b
                    for b in ser_blocks
                    if isinstance(b, dict) and str(b.get("id")) == str(block_id)
                ),
                None,
            )
            ser_content = ser_block.get("content") if isinstance(ser_block, dict) else None
            logger.info(
                "[hatch-generate] serialized block keys=%s",
                list(ser_content.keys()) if isinstance(ser_content, dict) else type(ser_content),
            )

        return {
            "modules_generated": 1,
            "modules": [serialized],
            "status": "complete",
            "message": "Block regenerated successfully.",
        }

    # Keep old method name for any internal callers
    async def _generate_module_content(self, db, module: HatchModule, company_context: str) -> None:
        """Legacy wrapper — generates and writes in one shot (used by regenerate_single_block path)."""
        block_flow = self._get_block_flow(module)
        blocks_data, milestone_config, assessment_config = (
            await self._generate_module_content_parallel(module, company_context)
        )
        module.block_flow = [b["type"] for b in blocks_data] or list(block_flow)
        self._write_module_to_db(db, module, blocks_data, milestone_config, assessment_config)
        from app.features.hatch_courses.content_completion import module_has_complete_content

        module.status = "ready" if module_has_complete_content(db, module) else "draft"

    def _get_block_flow(self, module: HatchModule) -> List[str]:
        """Resolve block flow for generation.

        Prefer the persisted ``module.block_flow`` (library / Sales Ramp courses set this
        at outline time). Only fall back to the fixed new-hire template when no flow is
        stored — otherwise titles like "Discovery" would pick the 13-module template
        instead of the admin outline and lesson generation would fail completion checks.
        """
        persisted = getattr(module, "block_flow", None)
        if isinstance(persisted, list) and len(persisted) > 0:
            return _strip_lesson_video_from_flow([str(x) for x in persisted])

        from app.features.hatch_courses.new_hire_course import default_content_types_for_title

        title = module.title or ""
        flow = default_content_types_for_title(title)
        if flow:
            return _strip_lesson_video_from_flow([str(x) for x in flow])
        return _strip_lesson_video_from_flow(["intro", "read", "read", "quiz", "complete"])

    async def _generate_milestone_config_for_plan(
        self, plan: _ModuleGenPlan, company_context: str
    ) -> dict:
        shim = HatchModule(title=plan.title, description=plan.description)
        return await self._generate_milestone_config(shim, company_context)

    async def _generate_assessment_config_for_plan(
        self, plan: _ModuleGenPlan, company_context: str
    ) -> dict:
        shim = HatchModule(title=plan.title, description=plan.description)
        return await self._generate_assessment_config(shim, company_context)

    async def _generate_milestone_config(self, module: HatchModule, company_context: str) -> dict:
        prompt = f"""Generate a milestone call scenario for a sales training module.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or ''}

Return JSON:
{{
    "scenario": "Detailed scenario description (2-3 sentences)",
    "persona_config": {{
        "name": "Realistic name",
        "role": "Prospect title",
        "disc_type": "D|I|S|C",
        "industry": "Industry",
        "company_type": "Company type",
        "background": "Brief background",
        "objection_patterns": ["Objection 1", "Objection 2"]
    }},
    "objectives": ["Objective 1", "Objective 2", "Objective 3"],
    "pass_criteria": "Description of what the rep must demonstrate",
    "duration_seconds": 300,
    "max_attempts": 3
}}"""

        try:
            return await _call_llm(
                api_key=self.api_key,
                messages=[
                    {
                        "role": "system",
                        "content": "Generate a realistic sales training call scenario. Return ONLY valid JSON.",
                    },
                    {"role": "user", "content": prompt},
                ],
            )
        except Exception as e:
            logger.error(f"Milestone config generation failed: {e}")
            return {
                "scenario": f"Practice scenario for {module.title}",
                "persona_config": {"name": "Alex Chen", "role": "VP Sales", "disc_type": "D"},
                "objectives": ["Demonstrate key skills from this module"],
                "pass_criteria": "Complete the call addressing the main objectives",
                "duration_seconds": 300,
                "max_attempts": 3,
            }

    async def _generate_assessment_config(self, module: HatchModule, company_context: str) -> dict:
        prompt = f"""Generate an assessment quiz for a sales training module.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or ''}

Return JSON:
{{
    "questions": [
        {{
            "question": "Question text",
            "options": ["A", "B", "C", "D"],
            "correct_answer": 0,
            "explanation": "Why this is correct on a real call"
        }}
    ],
    "pass_threshold": 0.8,
    "max_attempts": 3
}}

Generate 4-5 questions testing real understanding, not trivia.
Each question must have exactly 4 options, exactly one correct_answer (0-3),
and a non-empty explanation of 1-2 sentences in plain coaching language."""

        try:
            from app.llm_guardrails import deliver_assessment_quiz
            from app.llm_guardrails.shapes import AssessmentQuizShape

            raw = await _call_llm(
                api_key=self.api_key,
                messages=[
                    {
                        "role": "system",
                        "content": "Generate assessment quiz questions. Return ONLY valid JSON.",
                    },
                    {"role": "user", "content": prompt},
                ],
                schema_model=AssessmentQuizShape,
                schema_name="assessment_quiz",
            )
            return deliver_assessment_quiz(raw, topic=module.title)
        except Exception as e:
            logger.error(f"Assessment config generation failed: {e}")
            from app.llm_guardrails import deliver_assessment_quiz

            return deliver_assessment_quiz({}, topic=module.title or "this module")
