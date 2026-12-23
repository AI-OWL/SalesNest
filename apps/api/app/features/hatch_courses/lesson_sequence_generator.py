"""
LLM planning + generation for ``lesson_sequence`` blocks.

Plan (one call per module): per-lesson situation, 2–5 key points with verbatim
source quotes from Company Information / uploaded documents, practice formats.

Generate (per lesson):
  1. Teaching call  → context, core_knowledge, why_it_matters
  2. Weak teaching steps regenerated individually (≤ 3 retries each)
  3. Teaching fact-checked against Company Information (LLM judge)
  4. Practice call  → guided_practice, open_practice, check — fed the generated
     core_knowledge so practice applies the same key points
  5. Weak practice steps regenerated individually (≤ 3 retries each)
  6. Anything still failing → grounded deterministic fallback, flagged in ``quality``
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, Dict, List, Optional, Sequence
from uuid import UUID

from app.lib.human_copy import humanize_display_text

from .lesson_sequence import (
    GUIDED_FORMATS,
    LESSON_STEP_ORDER,
    MAX_KEY_POINTS,
    MIN_KEY_POINTS,
    OPEN_FORMATS,
    PRACTICE_STEP_TYPES,
    TEACHING_STEP_TYPES,
    assemble_lesson_payload,
    core_knowledge_text,
    fallback_step,
    humanize_lesson_sequence_payload,
    key_point_ids,
    lesson_plan_is_usable,
    lesson_steps_issues,
    lesson_summary_for_prompt,
    normalize_lesson_plan,
    normalize_step,
)

logger = logging.getLogger(__name__)

MAX_STEP_RETRIES = 3
_CONTEXT_CHARS = 12000
_DOC_CHARS = 9000
_MODEL = "gpt-4o-mini"

_GROUNDING_RULES = """GROUNDING RULES (strict):
- COMPANY INFORMATION and SOURCE DOCUMENT are the only source of facts. Prefer extraction plus a
  light rewrite: copy product names, numbers, policies, terms, buyer details, and rules verbatim.
- Never invent features, prices, statistics, customers, competitors, or policies. If a detail is
  missing, teach the behavior and say what the rep should confirm, without making it up.
- Any `source` / `source_quote` field must be a VERBATIM snippet (8–30 words) copied from
  COMPANY INFORMATION or SOURCE DOCUMENT. Leave it empty rather than paraphrase.
- The topic can be anything (product, process, ethics, policy, compliance, soft skill). Teach the
  admin's topic in this company's world; do not drift into a generic sales lesson.
- No filler: no "in today's fast-paced world", "best practices", "it is important to", clichés."""

_PLANNER_SYSTEM = f"""You are a senior instructional designer who builds structured lessons for
a company's own employees. For each lesson you plan: a concrete situation that makes the topic
real, 2–5 key points the learner must know, and practice formats.

{_GROUNDING_RULES}

Return JSON only:
{{"lessons": [{{
  "title": "lesson title (keep the given title)",
  "situation": "2–3 sentences: who, where, what just happened, what is at stake",
  "key_points": [{{"text": "one specific, testable fact or rule (≤ 30 words)", "source_quote": "verbatim snippet or empty"}}],
  "guided_format": "best_response | diagnose | next_step",
  "open_format": "scenario_response | free_response | roleplay",
  "check_kinds": ["mcq", "true_false", "ranking"]
}}]}}
Key points must be distinct across lessons. Choose `ranking` only when order truly matters
(steps of a process, priority). Choose `roleplay` only for conversational skills."""

_TEACHING_SYSTEM = f"""You design the teaching half of one interactive sales lesson.
The rep should learn by working a customer situation, not by reading a chapter.
Output three blocks in order: context, core_knowledge, why_it_matters.

{_GROUNDING_RULES}

BLOCK RULES:
- context: start with the customer, not the product. Write a short customer scenario
  (40–90 words) in second person: who walks in, what they need, and what the rep must
  find out before recommending anything. Optional `question` the lesson will answer.
- core_knowledge: one concept at a time. `summary` is the explore prompt (1 sentence).
  2–4 `sections`, one concept each, 25–55 words, with the specific names, numbers, or
  differences a rep must know. 3–6 `key_facts`, one line each, with `source` = verbatim
  snippet when available. Do not write a specification dump. Every section and fact
  carries the `key_point_id` it teaches.
- why_it_matters: 2–4 sentences connecting those facts to this customer's priorities
  (budget, use, timing, risk). Say what the rep should confirm when a company policy
  or price is not in the source material.
- Never invent store policy, inventory, incentives, guarantees, or unpublished specs.

Return JSON only:
{{"context": {{"title": "", "scenario": "", "role": "", "stakes": "", "question": ""}},
 "core_knowledge": {{"title": "", "summary": "", "sections": [{{"heading": "", "body": "", "key_point_id": ""}}],
                    "key_facts": [{{"fact": "", "source": "", "key_point_id": ""}}]}},
 "why_it_matters": {{"title": "", "body": ""}}}}"""

_PRACTICE_SYSTEM = f"""You write the practice half of one structured lesson. Practice must apply
EXACTLY the facts taught in CORE KNOWLEDGE (same names, numbers, rules) — never a new topic.

{_GROUNDING_RULES}

BLOCK RULES:
- guided_practice: a short realistic scenario + prompt with 3–4 `choices`; exactly one has
  `correct: true`. Every choice has `feedback` explaining why it is right or wrong using the
  taught facts. Include a `hint` (nudge, not the answer) and an `explanation` (the recommended path).
  Format meanings: best_response = pick the best reply; diagnose = spot what went wrong;
  next_step = choose the right next action.
- guided_practice: an early application. Give a customer situation and ask which product area
  or next question the rep should use first. Move the rep toward the customer's need, not a
  memorized feature list.
- open_practice: format MUST be `roleplay`. The customer speaks first and does not agree
  automatically. The rep has to ask about priorities, use only verified facts, and explain
  relevant benefits. `criteria` = 2–4 observable competencies (fact accuracy, discovery before
  recommending, benefit tied to the need, no unsupported claims). `exemplar` = a strong spoken answer.
- check: recall without the product guide. 2–4 questions. Prefer asking the rep to retrieve a
  taught fact or distinction. mcq: `options` (3–4) + `correct_index`. true_false: `prompt` is
  the statement + boolean `correct`. ranking: `items` (3–5) in the CORRECT order. Every question
  has an `explanation` and a `key_point_id`.

Return JSON only:
{{"guided_practice": {{"format": "", "title": "", "scenario": "", "prompt": "", "hint": "",
   "choices": [{{"text": "", "correct": false, "feedback": ""}}], "explanation": "", "key_point_id": ""}},
 "open_practice": {{"format": "", "title": "", "scenario": "", "prompt": "", "criteria": [""],
   "exemplar": "", "key_point_id": ""}},
 "check": {{"title": "", "questions": [{{"kind": "mcq", "prompt": "", "options": [""], "correct_index": 0,
   "explanation": "", "key_point_id": ""}}]}}}}"""


def _clip(text: Optional[str], n: int) -> str:
    t = (text or "").strip()
    return t if len(t) <= n else t[:n].rsplit(" ", 1)[0] + " …"


def grounding_context(company_context: str, source_document: Optional[str]) -> str:
    """Combined text that key-point quotes and core facts are validated against."""
    return "\n\n".join(
        p for p in ((source_document or "").strip(), (company_context or "").strip()) if p
    )


def _context_section(
    *,
    company_context: str,
    source_document: Optional[str],
    course_prior_material: str = "",
    admin_subject: str = "",
) -> str:
    parts: List[str] = []
    if source_document:
        parts.append(
            "SOURCE DOCUMENT (uploaded for this course — primary subject matter):\n"
            + _clip(source_document, _DOC_CHARS)
        )
    parts.append("COMPANY INFORMATION:\n" + _clip(company_context, _CONTEXT_CHARS))
    if (admin_subject or "").strip():
        parts.append("ADMIN BRIEF (what this course must teach):\n" + _clip(admin_subject, 3000))
    if (course_prior_material or "").strip():
        parts.append(
            "COURSE SO FAR (earlier modules — build on, do not reteach):\n"
            + _clip(course_prior_material, 3000)
        )
    return "\n\n".join(parts)


def _key_points_block(plan: Dict[str, Any]) -> str:
    lines = []
    for kp in plan.get("key_points") or []:
        src = f' (source: "{kp.get("source")}")' if kp.get("source") else ""
        lines.append(f"[{kp.get('id')}] {kp.get('text')}{src}")
    return "\n".join(lines)


async def _llm_json(
    api_key: str,
    system: str,
    user: str,
    *,
    semaphore: Optional[asyncio.Semaphore],
    temperature: float,
) -> Dict[str, Any]:
    from app.features.hatch_courses.ai_content_generator import _call_llm

    out = await _call_llm(
        api_key=api_key,
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        model=_MODEL,
        semaphore=semaphore,
        temperature=temperature,
    )
    return out if isinstance(out, dict) else {}


# ---------------------------------------------------------------------------
# Planning
# ---------------------------------------------------------------------------


def _fallback_key_points(title: str, module_description: str) -> List[str]:
    sentences = [
        s.strip()
        for s in (module_description or "").replace("\n", " ").split(".")
        if len(s.strip()) > 20
    ]
    pts = sentences[:MAX_KEY_POINTS]
    while len(pts) < MIN_KEY_POINTS:
        pts.append(
            f"What {title} requires in practice"
            if not pts
            else f"How {title} shows up in a real situation"
        )
    return pts


async def plan_lessons_for_module(
    *,
    api_key: str,
    module_title: str,
    module_description: str,
    lesson_titles: Sequence[str],
    company_context: str,
    source_document: Optional[str] = None,
    course_prior_material: str = "",
    admin_subject: str = "",
    lesson_indices: Optional[Sequence[int]] = None,
    semaphore: Optional[asyncio.Semaphore] = None,
) -> List[Dict[str, Any]]:
    """One plan per lesson title (same order). Never raises — falls back to deterministic plans.

    ``lesson_indices`` = each title's position in the module, so lesson keys stay stable
    when only some lessons are (re)planned.
    """
    titles = [str(t).strip() for t in lesson_titles if str(t).strip()] or [
        module_title or "Lesson 1"
    ]
    indices = list(lesson_indices or range(len(titles)))
    ground = grounding_context(company_context, source_document)
    user = "\n\n".join(
        [
            _context_section(
                company_context=company_context,
                source_document=source_document,
                course_prior_material=course_prior_material,
                admin_subject=admin_subject,
            ),
            f"MODULE: {module_title}\nDESCRIPTION: {module_description or '(none)'}",
            "LESSONS (plan each, keep titles and order):\n"
            + "\n".join(f"{i + 1}. {t}" for i, t in enumerate(titles)),
        ]
    )
    raw_lessons: List[Any] = []
    try:
        result = await _llm_json(
            api_key, _PLANNER_SYSTEM, user, semaphore=semaphore, temperature=0.3
        )
        raw_lessons = result.get("lessons") if isinstance(result.get("lessons"), list) else []
    except Exception as exc:
        logger.warning("[lesson-plan] planning failed for %r: %s", module_title, exc)

    plans: List[Dict[str, Any]] = []
    for i, title in enumerate(titles):
        raw = raw_lessons[i] if i < len(raw_lessons) and isinstance(raw_lessons[i], dict) else {}
        plan = normalize_lesson_plan(
            {**raw, "title": title},
            title=title,
            index=indices[i] if i < len(indices) else i,
            context=ground,
            fallback_key_points=_fallback_key_points(title, module_description),
        )
        plans.append(plan)
    grounded = sum(1 for p in plans for kp in p["key_points"] if kp["grounded"])
    total = sum(len(p["key_points"]) for p in plans)
    logger.info(
        "[lesson-plan] module=%r lessons=%s key_points=%s grounded=%s",
        module_title,
        len(plans),
        total,
        grounded,
    )
    return plans


def merge_approved_plans(
    approved: Sequence[Any],
    *,
    lesson_titles: Sequence[str],
    context: str,
) -> List[Optional[Dict[str, Any]]]:
    """Admin-approved plans aligned to lesson titles (None where unusable)."""
    out: List[Optional[Dict[str, Any]]] = []
    for i, title in enumerate(lesson_titles):
        raw = approved[i] if i < len(approved) else None
        if not isinstance(raw, dict):
            out.append(None)
            continue
        plan = normalize_lesson_plan(
            {**raw, "admin_approved": True}, title=title, index=i, context=context
        )
        out.append(plan if lesson_plan_is_usable(plan) else None)
    return out


# ---------------------------------------------------------------------------
# Generation
# ---------------------------------------------------------------------------


def _lesson_header(
    plan: Dict[str, Any], module_title: str, module_description: str, siblings: str
) -> str:
    lines = [
        f"MODULE: {module_title}",
        f"MODULE DESCRIPTION: {module_description or '(none)'}",
        f"LESSON: {plan.get('title')}",
        f"PLANNED SITUATION: {plan.get('situation') or '(write one)'}",
        "KEY POINTS (teach exactly these; use their ids in key_point_id):",
        _key_points_block(plan),
    ]
    if siblings.strip():
        lines += ["", "OTHER LESSONS IN THIS MODULE (do not overlap):", siblings]
    return "\n".join(lines)


def _normalize_steps(
    raw: Dict[str, Any], types: Sequence[str], plan: Dict[str, Any]
) -> Dict[str, Dict[str, Any]]:
    ids = key_point_ids(plan)
    return {
        st: normalize_step(st, raw.get(st), lesson_key=plan["lesson_key"], key_point_ids_=ids)
        for st in types
        if isinstance(raw.get(st), dict)
    }


async def _regenerate_step(
    *,
    api_key: str,
    system: str,
    base_user: str,
    step_type: str,
    issues: List[str],
    current: Dict[str, Any],
    plan: Dict[str, Any],
    semaphore: Optional[asyncio.Semaphore],
) -> Optional[Dict[str, Any]]:
    user = (
        f"{base_user}\n\nREWRITE ONLY the `{step_type}` block. The previous version failed review:\n"
        + "\n".join(f"- {i}" for i in issues)
        + f"\n\nPrevious version:\n{json.dumps(current, ensure_ascii=False)[:3000]}"
        + f'\n\nReturn JSON only: {{"{step_type}": {{...}}}}'
    )
    try:
        raw = await _llm_json(api_key, system, user, semaphore=semaphore, temperature=0.3)
    except Exception as exc:
        logger.warning("[lesson-seq] regenerate %s failed: %s", step_type, exc)
        return None
    return _normalize_steps(raw, [step_type], plan).get(step_type)


async def _repair_steps(
    steps: Dict[str, Dict[str, Any]],
    types: Sequence[str],
    *,
    api_key: str,
    system: str,
    base_user: str,
    plan: Dict[str, Any],
    ground: str,
    semaphore: Optional[asyncio.Semaphore],
    retries: Dict[str, int],
) -> Dict[str, Dict[str, Any]]:
    """Regenerate failing steps individually, up to MAX_STEP_RETRIES retries each."""
    for _ in range(MAX_STEP_RETRIES):
        failing = {
            st: issues
            for st, issues in lesson_steps_issues(steps, context=ground).items()
            if st in types and retries.get(st, 0) < MAX_STEP_RETRIES
        }
        if not failing:
            break
        results = await asyncio.gather(
            *[
                _regenerate_step(
                    api_key=api_key,
                    system=system,
                    base_user=base_user,
                    step_type=st,
                    issues=issues,
                    current=steps.get(st) or {},
                    plan=plan,
                    semaphore=semaphore,
                )
                for st, issues in failing.items()
            ]
        )
        for st, new in zip(failing, results):
            retries[st] = retries.get(st, 0) + 1
            if new is not None:
                steps[st] = new
    return steps


async def _fact_check_teaching(
    teaching: Dict[str, Dict[str, Any]],
    *,
    api_key: str,
    base_user: str,
    plan: Dict[str, Any],
    module_title: str,
    company_context: str,
    source_document: Optional[str],
    ground: str,
    semaphore: Optional[asyncio.Semaphore],
) -> tuple[Dict[str, Dict[str, Any]], bool]:
    """LLM judge over teaching steps. Returns (steps, used_fallback)."""
    from app.llm_guardrails.verify_facts import context_from_sources, verify_or_retry

    blocks = context_from_sources(source_document, company_context)
    if not blocks:
        return teaching, False

    async def _regenerate(hint: str) -> Dict[str, Dict[str, Any]]:
        raw = await _llm_json(
            api_key,
            _TEACHING_SYSTEM,
            f"{base_user}\n\nFACT-CHECK RETRY: {hint}\nRemove or correct every claim not supported "
            "by COMPANY INFORMATION / SOURCE DOCUMENT.",
            semaphore=semaphore,
            temperature=0.0,
        )
        fresh = _normalize_steps(raw, list(TEACHING_STEP_TYPES), plan)
        return {**teaching, **fresh}

    extraction = {st: fallback_step(st, plan) for st in TEACHING_STEP_TYPES}
    objective = " ".join(
        [
            module_title,
            str(plan.get("title") or ""),
            "; ".join(kp["text"] for kp in plan.get("key_points") or []),
        ]
    )
    checked = await verify_or_retry(
        teaching,
        context_blocks=blocks,
        regenerate=_regenerate,
        fallback=extraction,
        label=f"hatch:lesson_sequence:{plan.get('lesson_key')}",
        objective=objective,
    )
    if checked is extraction:
        return extraction, True
    checked = checked if isinstance(checked, dict) else teaching
    # A judge-approved rewrite can still be structurally thin; keep the better version.
    if lesson_steps_issues(checked, context=ground).get(
        "core_knowledge"
    ) and not lesson_steps_issues(teaching, context=ground).get("core_knowledge"):
        return teaching, False
    return checked, False


async def generate_lesson_sequence(
    *,
    api_key: str,
    plan: Dict[str, Any],
    module_title: str,
    module_description: str = "",
    company_context: str,
    source_document: Optional[str] = None,
    course_prior_material: str = "",
    admin_subject: str = "",
    sibling_plans: Sequence[Dict[str, Any]] = (),
    semaphore: Optional[asyncio.Semaphore] = None,
    organization_id: Optional[UUID] = None,
    course_id: Optional[UUID] = None,
) -> Dict[str, Any]:
    """Generate one full lesson_sequence payload; weak steps degrade to grounded fallbacks.

    Raises ``RuntimeError`` only when both LLM calls fail (slot stays incomplete → module retry).
    """
    ground = grounding_context(company_context, source_document)
    siblings = "\n".join(
        lesson_summary_for_prompt(p)
        for p in sibling_plans
        if p.get("lesson_key") != plan.get("lesson_key")
    )
    base_user = "\n\n".join(
        [
            _context_section(
                company_context=company_context,
                source_document=source_document,
                course_prior_material=course_prior_material,
                admin_subject=admin_subject,
            ),
            _lesson_header(plan, module_title, module_description, siblings),
        ]
    )
    retries: Dict[str, int] = {}
    teaching_types = [st for st in LESSON_STEP_ORDER if st in TEACHING_STEP_TYPES]
    practice_types = [st for st in LESSON_STEP_ORDER if st in PRACTICE_STEP_TYPES]

    # 1–2. Teaching + repair
    steps: Dict[str, Dict[str, Any]] = {}
    llm_calls_ok = 0
    try:
        raw = await _llm_json(
            api_key, _TEACHING_SYSTEM, base_user, semaphore=semaphore, temperature=0.4
        )
        steps.update(_normalize_steps(raw, teaching_types, plan))
        llm_calls_ok += 1
    except Exception as exc:
        logger.warning("[lesson-seq] teaching call failed for %r: %s", plan.get("title"), exc)
    steps = await _repair_steps(
        steps,
        teaching_types,
        api_key=api_key,
        system=_TEACHING_SYSTEM,
        base_user=base_user,
        plan=plan,
        ground=ground,
        semaphore=semaphore,
        retries=retries,
    )

    # 3. Fact-check teaching (only when it is structurally sound — fallbacks are extraction already)
    fact_fallback = False
    teaching_issues = {
        st: i
        for st, i in lesson_steps_issues(steps, context=ground).items()
        if st in teaching_types
    }
    if not teaching_issues:
        try:
            checked, fact_fallback = await _fact_check_teaching(
                {st: steps[st] for st in teaching_types},
                api_key=api_key,
                base_user=base_user,
                plan=plan,
                module_title=module_title,
                company_context=company_context,
                source_document=source_document,
                ground=ground,
                semaphore=semaphore,
            )
            steps.update(checked)
        except Exception as exc:
            logger.warning("[lesson-seq] fact-check errored for %r: %s", plan.get("title"), exc)

    # 4–5. Practice derived from the generated core knowledge + repair
    core = steps.get("core_knowledge") or fallback_step("core_knowledge", plan)
    practice_user = (
        f"{base_user}\n\nCORE KNOWLEDGE TAUGHT (practice must apply these exact facts):\n"
        f"{core_knowledge_text(core)}\n\nALLOWED FORMATS: guided={plan.get('guided_format')} "
        f"(one of {', '.join(GUIDED_FORMATS)}); open={plan.get('open_format')} "
        f"(one of {', '.join(OPEN_FORMATS)}); check kinds={', '.join(plan.get('check_kinds') or [])}"
    )
    try:
        raw = await _llm_json(
            api_key, _PRACTICE_SYSTEM, practice_user, semaphore=semaphore, temperature=0.5
        )
        steps.update(_normalize_steps(raw, practice_types, plan))
        llm_calls_ok += 1
    except Exception as exc:
        logger.warning("[lesson-seq] practice call failed for %r: %s", plan.get("title"), exc)
    if llm_calls_ok == 0:
        # Leave the slot incomplete so the library job's per-module retry runs.
        raise RuntimeError(f"Lesson generation unavailable for {plan.get('title')!r}")
    steps = await _repair_steps(
        steps,
        practice_types,
        api_key=api_key,
        system=_PRACTICE_SYSTEM,
        base_user=practice_user,
        plan=plan,
        ground=ground,
        semaphore=semaphore,
        retries=retries,
    )

    # 6. Fallbacks for anything still failing
    remaining = lesson_steps_issues(steps, context=ground)
    fallback_steps = sorted(remaining)
    for st in fallback_steps:
        steps[st] = fallback_step(st, plan)
    if fact_fallback:
        fallback_steps = sorted(set(fallback_steps) | set(teaching_types))
    if fallback_steps:
        logger.warning(
            "[lesson-seq] lesson=%r fallback steps=%s issues=%s",
            plan.get("title"),
            fallback_steps,
            {k: v[:2] for k, v in remaining.items()},
        )

    quality = {
        "fallbackSteps": fallback_steps,
        "retries": {st: retries.get(st, 0) for st in LESSON_STEP_ORDER},
        "factCheckFallback": fact_fallback,
        "groundedKeyPoints": sum(1 for kp in plan.get("key_points") or [] if kp.get("grounded")),
        "adminApproved": bool(plan.get("admin_approved")),
    }
    open_step = steps.get("open_practice")
    if isinstance(open_step, dict):
        # Stage 5 is a spoken customer conversation, including when the model
        # returned a written drill.
        open_step["format"] = "roleplay"
        steps["open_practice"] = open_step
    payload = assemble_lesson_payload(plan, steps, quality=quality)
    payload = humanize_lesson_sequence_payload(payload, humanize_display_text)
    from .lesson_product_media import enrich_lesson_with_product_media

    return await enrich_lesson_with_product_media(
        payload,
        api_key=api_key,
        module_title=module_title,
        company_context=ground,
        organization_id=organization_id,
        course_id=course_id,
    )
