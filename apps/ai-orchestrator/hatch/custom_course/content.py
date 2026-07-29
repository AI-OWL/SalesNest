"""
DNA + admin Q&A grounded content for custom courses using Sales Ramp pedagogy.
Uses chunked prompts (same pattern as new-hire bundles).
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

from hatch.company_dna.context_chunks import build_chunked_prompt
from hatch.new_hire_bundles.shared import (
    guided_practice,
    standard_assessment,
    standard_quiz,
)
from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_ai.llm import OpenAIConnectionError, openai_chat_json
from app.features.hatch_courses.course_pedagogy import (
    classify_read_screen,
    lesson_topic_for_read_index,
)

logger = logging.getLogger(__name__)


def _admin_brief_section(module_metadata: Dict[str, Any]) -> str:
    parts: List[str] = []
    brief = (module_metadata.get("creation_brief") or "").strip()
    if brief:
        parts.append(f"ADMIN COURSE DESIGN BRIEF:\n{brief[:6000]}")
    diff = (module_metadata.get("difficulty") or "").strip()
    if diff:
        parts.append(f"DIFFICULTY LEVEL: {diff}")
    exp = (module_metadata.get("expectations") or "").strip()
    if exp:
        parts.append(f"EXPECTED OUTCOMES:\n{exp[:3000]}")
    return "\n\n".join(parts)


def _read_payload_valid(payload: dict) -> bool:
    moments = payload.get("moments")
    if not isinstance(moments, list) or not moments:
        return False
    valid_kinds = {"point", "quote", "avoid"}
    for m in moments:
        if not isinstance(m, dict):
            return False
        if m.get("kind") not in valid_kinds:
            return False
        if not str(m.get("text") or "").strip():
            return False
    return True


def _warn_read_payload_quality(payload: dict, *, context: str = "") -> None:
    """Soft signal only — log when teaching moments may be missing (no hard reject)."""
    moments = payload.get("moments")
    if not isinstance(moments, list):
        return
    total = len(moments)
    if total < 3:
        return
    point_count = sum(
        1 for m in moments if isinstance(m, dict) and m.get("kind") == "point"
    )
    if point_count == 0:
        logger.warning(
            'read payload quality: %s has %d moments but zero "point" moments — '
            "possible scripting-without-teaching",
            context or "screen",
            total,
        )


READ_CONCEPT_STRUCTURE_RULES = (
    '0. EVERY screen must include at least 1-2 "point" moments teaching the actual underlying '
    "concept — what this is, why it's true, what the framework is — BEFORE any scripted lines. "
    'Never jump straight to "say this" phrasing without first explaining the idea being applied. '
    "Teach the concept, then show how to phrase it — not phrasing alone with no concept behind it.\n"
    '1. Treat each distinct idea/concept on a screen separately. For EACH concept: 1-2 "point" moments '
    'teaching it, then AT MOST ONE example — a single "quote" moment, optionally paired with ONE '
    '"avoid" moment for contrast. Never give the same concept multiple "quote" variations restating '
    "it in different words — one sharp example beats three similar ones.\n"
    "2. A screen covering multiple distinct concepts may have multiple examples total (one per "
    'concept) — the "one example" limit applies per concept, not per whole screen.\n'
    '3. If you notice yourself writing a second or third "quote" for a concept already covered, stop — '
    "either move to a genuinely different concept or end the screen.\n"
    '4. Scripted moments ("quote" and "avoid" combined) should not outnumber "point" moments by more '
    "than roughly 1:1 within any single concept grouping."
)

READ_SCRIPTING_RULES = (
    '5. "quote" moments must be LITERAL, FIRST-PERSON, ready-to-speak sentences — not descriptions '
    'of what to say. Never use phrasing like "explain that..." or "a strong rep might say..."; '
    "write the actual words the rep would say, as if speaking them right now.\n"
    '6. Every "quote" and "avoid" moment must reference something SPECIFIC and concrete from '
    "Company DNA (actual product name, real objection, ICP, pricing model, process) — never "
    "generic sales phrasing that could apply to any company.\n"
    '7. "label" on a "quote" moment should frame WHEN or WHY to say this '
    '(e.g. "Say this when they ask what you do:"), not just repeat the heading.\n'
    "8. Do NOT write in third person about what a rep should do — write the rep's actual words."
)


def _read_fallback(topic: str, module_title: str) -> dict:
    return {
        "eyebrow": module_title,
        "title": topic or f"About {module_title}",
        "moments": [
            {
                "kind": "point",
                "text": f"Content for this lesson on {topic or module_title} is being prepared.",
            }
        ],
    }


async def _llm_pedagogy_json(
    organization_id: UUID,
    *,
    module_title: str,
    focus: str,
    schema: str,
    extra: str = "",
) -> Optional[dict]:
    ctx = build_full_generation_context(organization_id)
    chunk = build_chunked_prompt(ctx, focus=focus)
    from app.features.hatch_courses.generation_prompts import custom_course_llm_extra

    system = (
        f"You are a senior sales rep writing enablement for module «{module_title}». "
        "Return ONLY valid JSON. Use Company DNA and web context — no generic methodology. "
        "Tone: warm, practical, confident — like coaching a rep you want to succeed on their next call. "
        f"{custom_course_llm_extra()}\n{extra}"
    )
    user = f"COMPANY DNA (chunked):\n{chunk}\n\n{schema}"
    try:
        parsed = await openai_chat_json(system, user, temperature=0.28, timeout=90.0)
        return parsed if isinstance(parsed, dict) else None
    except OpenAIConnectionError as exc:
        logger.warning("custom_course LLM unreachable for %s: %s", module_title, exc)
        return None
    except Exception:
        logger.exception("custom_course LLM failed for %s", module_title)
        return None


async def payload_for_pedagogy_block(
    organization_id: UUID,
    module_title: str,
    module_description: str,
    block_type: str,
    block_flow: List[str],
    block_index: int,
    module_metadata: Dict[str, Any],
    brief: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """Return a screen payload for sales_ramp pedagogy modules, or None to fall back."""
    lesson_topics: List[str] = list(module_metadata.get("lesson_topics") or [])
    admin_section = _admin_brief_section(module_metadata)

    if block_type == "intro":
        objectives = lesson_topics[:5] or [
            "apply skills on live calls",
            "communicate clearly with buyers",
            "pass the module voice certification",
        ]
        intro_parsed = await _llm_pedagogy_json(
            organization_id,
            module_title=module_title,
            focus="module intro",
            schema=(
                f"{admin_section}\n\n"
                f"Module: {module_title}\nDescription: {module_description[:800]}\n"
                'Return {"subtitle":"one engaging sentence for reps","body":"2-3 short paragraphs",'
                '"learnItems":["skill 1","skill 2","skill 3"],"outcomes":["outcome 1","outcome 2"]}'
            ),
            extra="Make reps excited to learn — specific to this company, not generic onboarding fluff.",
        )
        subtitle = (
            str(intro_parsed.get("subtitle")).strip()
            if isinstance(intro_parsed, dict) and intro_parsed.get("subtitle")
            else f"What you'll practice in {module_title} — grounded in your Company DNA."
        )
        body = (
            str(intro_parsed.get("body")).strip()
            if isinstance(intro_parsed, dict) and intro_parsed.get("body")
            else (module_description or f"Build practical skills for {module_title.lower()}.")[:500]
        )
        learn_items = (
            list(intro_parsed.get("learnItems") or [])
            if isinstance(intro_parsed, dict)
            else objectives
        )
        outcomes = (
            list(intro_parsed.get("outcomes") or []) if isinstance(intro_parsed, dict) else []
        )
        learn_use = [str(x).strip() for x in learn_items if str(x).strip()][:5] or objectives
        outcomes_use = [str(x).strip() for x in outcomes if str(x).strip()][:4] or [
            "explain concepts in your own words on a live call",
            "stay customer-focused under light pushback",
            "pass the voice certification",
        ]
        return {
            "title": (module_title.split()[0] if module_title else "Module"),
            "titleAccent": " ".join((module_title or "Module").split()[1:]),
            "subtitle": subtitle[:400],
            "body": body[:1200],
            "floorLabel": module_title,
            "missionTitle": "In this module, you'll learn:",
            "objectives": [
                {"num": f"{i+1:02d}", "text": x, "tag": ""} for i, x in enumerate(learn_use)
            ],
            "reward": {
                "icon": "🎙",
                "label": "Certification",
                "text": "Live AI voice readiness check before the next module unlocks.",
            },
            "accentColor": "cyan",
            "companyOverview": {
                "learnHeading": "In this module, you'll learn:",
                "learnItems": learn_use,
                "outcomesHeading": "By the end you should be able to:",
                "outcomes": outcomes_use,
                "certificationHeading": "Certification preview",
                "certificationIntro": "A short live conversation with an AI buyer.",
                "certificationCriteriaHeading": "The AI evaluates:",
                "certificationCriteria": [
                    "clarity",
                    "confidence",
                    "customer focus",
                    "professionalism",
                ],
            },
        }

    if block_type == "read":
        topic = lesson_topic_for_read_index(lesson_topics, block_flow, block_index)
        planner_hint = (brief or {}).get("topic", topic)
        lesson_title = topic[:120] or module_title
        read_role = classify_read_screen(block_flow, block_index)

        read_schema_base = (
            'Return {"eyebrow":"one short category label for this moment (e.g. company name, topic area)",'
            '"title":"a short specific title for this screen","moments":[{"kind":"point|quote|avoid",'
            '"label":"optional short caption above this line","text":"the actual content","caption":"optional '
            'short supporting note below"}]}'
        )

        if read_role == "examples":
            read_schema = (
                f"{admin_section}\n\n"
                f"Examples screen for module «{module_title}» — planner focus: {planner_hint}\n"
                f"{read_schema_base} with 4-6 moments. "
                'Start with 1-2 "point" moments teaching the situation/framework, then at most one '
                '"quote" per concept (optionally paired with one "avoid" for contrast). '
                'Include at least one "quote" (strong rep language) and one "avoid" (weak rep language) '
                "that contrast on the same buyer situation."
            )
            read_extra = (
                "This is the GOOD vs BAD EXAMPLES read — reps study contrasting language before practice. "
                "No placeholders.\n"
                "Rules for moments:\n"
                f"{READ_CONCEPT_STRUCTURE_RULES}\n"
                '9. After teaching each concept with "point" moments, use "quote" (what a strong rep says) '
                'and optionally "avoid" (what a weak rep says). Pair them so the contrast is obvious on '
                "the same buyer situation — one example pair per concept, not multiple restated quotes.\n"
                f"{READ_SCRIPTING_RULES}\n"
                '10. Ground each pair in a realistic moment from this module (objection, pitch, discovery, '
                "ICP talk track, etc.) using Company DNA specifics.\n"
                '11. Optional "caption" on an "avoid" moment may briefly say why the weak line fails — '
                "still in short rep-coaching tone, not third-person essay."
            )
            llm_focus = f"examples: {(planner_hint or topic or module_title)[:60]}"
        else:
            read_schema = (
                f"{admin_section}\n\n"
                f"Lesson topic: {planner_hint}\n"
                f"{read_schema_base} with 4-6 moments."
            )
            read_extra = (
                "This is a READ lesson — reps will study it before practice. No placeholders.\n"
                "Rules for moments:\n"
                f"{READ_CONCEPT_STRUCTURE_RULES}\n"
                '9. Include at least one "quote" moment wherever the rep would say something on a call — '
                'but only AFTER teaching the underlying concept with "point" moments first. '
                "Purely informational topics (company facts, mission statements) may use "
                '"point" moments only — do not force scripting where it does not fit.\n'
                f"{READ_SCRIPTING_RULES}\n"
                '10. When a "quote" shows the right way to say something, pair it with an "avoid" moment '
                "nearby showing a wrong way — the contrast should be obvious and instructive. "
                "One sharp example per concept — never multiple interchangeable quotes restating the same idea."
            )
            llm_focus = (planner_hint or topic or module_title)[:80]

        parsed = await _llm_pedagogy_json(
            organization_id,
            module_title=module_title,
            focus=llm_focus,
            schema=read_schema,
            extra=read_extra,
        )
        if isinstance(parsed, dict) and _read_payload_valid(parsed):
            _warn_read_payload_quality(
                parsed,
                context=f"{module_title}/{read_role}/{(planner_hint or topic or '')[:48]}",
            )
            return parsed
        logger.warning("Invalid read payload — using fallback")
        return _read_fallback(lesson_title, module_title)

    if block_type == "quiz":
        q = (brief or {}).get("topic") or f"Check your understanding of {module_title}"
        parsed = await _llm_pedagogy_json(
            organization_id,
            module_title=module_title,
            focus="quiz",
            schema=(
                f"{admin_section}\n\n"
                f'Return {{"question":"...","options":["A","B","C","D"],"correctIndex":0}} for: {q}'
            ),
        )
        if isinstance(parsed, dict) and parsed.get("question"):
            opts = parsed.get("options") or []
            if isinstance(opts, list) and len(opts) >= 2:
                try:
                    ci = int(parsed.get("correctIndex", 0))
                except (TypeError, ValueError):
                    ci = 0
                return standard_quiz(
                    str(parsed["question"]),
                    [str(o) for o in opts[:6]],
                    max(0, min(ci, len(opts) - 1)),
                )
        return standard_quiz(
            f"What best describes effective practice in «{module_title}»?",
            [
                "Clear, customer-focused language",
                "Feature-heavy monologues",
                "Skipping discovery",
                "Generic scripts only",
            ],
            0,
        )

    if block_type.startswith("activity_"):
        # Activity screens need block-specific payloads (rounds, pitches, scenarios, etc.).
        # Fall through to block_registry + generate_single_screen LLM path.
        return None

    if block_type == "module_assessment":
        from hatch.module_assessment.scope_guard import (
            default_trainee_scenario_brief,
            guard_assessment_llm_fields,
        )

        fallback_brief = default_trainee_scenario_brief(module_title)
        fallback_objectives = ["clarity", "confidence", "customer focus"]
        fallback_questions = [
            "Walk me through how you would handle this module's core skill on a call."
        ]
        parsed = await _llm_pedagogy_json(
            organization_id,
            module_title=module_title,
            focus="certification",
            schema=(
                f"{admin_section}\n\n"
                "scenarioBrief MUST be written for the TRAINEE (sales rep) reading the "
                "Situation card — e.g. 'You're calling a buyer who…'. Never write "
                "'You are a buyer evaluating…' or instruct the reader as if they are the "
                "bot. Stay within this module's skill — do not invent discovery, pitch, "
                "objection, or close tasks unless this module is about that skill.\n\n"
                'Return {"scenarioBrief":"...","objectives":["..."],"certificationQuestions":["..."]}'
            ),
        )
        if isinstance(parsed, dict):
            guarded = guard_assessment_llm_fields(
                module_title,
                candidate_brief=(
                    str(parsed["scenarioBrief"]).strip() if parsed.get("scenarioBrief") else None
                ),
                fallback_brief=fallback_brief,
                candidate_objectives=(
                    parsed.get("objectives") if isinstance(parsed.get("objectives"), list) else None
                ),
                fallback_objectives=fallback_objectives,
                candidate_questions=(
                    parsed.get("certificationQuestions")
                    if isinstance(parsed.get("certificationQuestions"), list)
                    else None
                ),
                fallback_questions=fallback_questions,
            )
            return standard_assessment(
                module_title,
                guarded["scenarioBrief"],
                guarded["objectives"] or fallback_objectives,
                guarded["certificationQuestions"] or fallback_questions,
            )
        return standard_assessment(
            module_title,
            fallback_brief,
            fallback_objectives,
            fallback_questions,
        )

    if block_type == "read" and "practice" in str((brief or {}).get("topic", "")).lower():
        return guided_practice(
            ["a realistic buyer with light skepticism"],
            ["explaining clearly", "simplifying when challenged"],
        )

    return None
