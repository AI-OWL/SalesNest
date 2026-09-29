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
    company_name,
    guided_practice,
    standard_assessment,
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
    '0. EVERY lesson screen teaches ONE idea only. Prefer another read screen later over packing '
    "multiple concepts onto this one.\n"
    '1. Include 1–2 "point" moments teaching the idea (what / why) BEFORE any scripted lines. '
    'Never jump straight to "say this" without teaching the concept.\n'
    '2. AT MOST ONE example on a lesson screen — a single "quote", optionally paired with ONE '
    '"avoid". Never multiple quote variations restating the same idea.\n'
    "3. Keep each moment to about one solid paragraph (3–5 speakable sentences). "
    "Not a 2-line stub, and not a wall of text.\n"
    '3b. Never put "caption" on "point" moments. Never emit meta notes like "Focus on…", '
    '"Remember to…", or "Make sure…" — put teaching into "text" only. '
    'Optional "caption" only on "quote"/"avoid" as a brief why-note.\n'
    '4. Scripted moments ("quote" and "avoid" combined) should not outnumber "point" moments.\n'
)

READ_SCRIPTING_RULES = (
    '5. "quote" moments must be LITERAL, FIRST-PERSON, ready-to-speak sentences — not descriptions '
    'of what to say. Never use phrasing like "explain that..." or "a strong rep might say..."; '
    "write the actual words the rep would say, as if speaking them right now.\n"
    '6. Every "quote" and "avoid" moment must reference something SPECIFIC and concrete from '
    "Company Information (actual product name, real objection, ICP, pricing model, process) — never "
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

    from hatch.coach_voice import COACH_FULL_CONTRACT, COACH_QUIZ_FEEDBACK

    system = (
        f"You are Hatch Coach writing learner content for module «{module_title}». "
        "Return ONLY valid JSON. Use Company Information and web context — no generic methodology. "
        "Teach for every screen: explain the why, guide when wrong, appreciate when correct. "
        f"{COACH_FULL_CONTRACT}\n{COACH_QUIZ_FEEDBACK}\n"
        f"{custom_course_llm_extra()}\n{extra}"
    )
    user = f"Company Information (chunked):\n{chunk}\n\n{schema}"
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
            else f"What you'll practice in {module_title} — grounded in your Company Information."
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
            '"label":"optional short heading above this line","text":"the actual content","caption":'
            '"optional why-note ONLY on quote/avoid — never on point, never meta instructions like Focus on…"}]}'
        )

        if read_role == "examples":
            read_schema = (
                f"{admin_section}\n\n"
                f"Examples screen for module «{module_title}» — planner focus: {planner_hint}\n"
                f"{read_schema_base} with 2–4 moments total. "
                'Optional 1 short "point" framing the situation, then exactly one "quote" '
                '(Say this) paired with one "avoid" (Not this) on the SAME buyer moment. '
                "Do not add extra script pairs."
            )
            read_extra = (
                "This is the GOOD vs BAD EXAMPLES read — one short contrast, then done. "
                "No placeholders. No multi-concept catalogs.\n"
                "Rules for moments:\n"
                f"{READ_CONCEPT_STRUCTURE_RULES}\n"
                '9. Use "quote" (what a strong rep says) paired with "avoid" (what a weak rep says) '
                "so the contrast is obvious. One pair only.\n"
                f"{READ_SCRIPTING_RULES}\n"
                "10. Ground the pair in a realistic moment from this module using Company Information.\n"
                '11. Optional short "caption" on "avoid" may say why the weak line fails.'
            )
            llm_focus = f"examples: {(planner_hint or topic or module_title)[:60]}"
        else:
            read_schema = (
                f"{admin_section}\n\n"
                f"Lesson topic: {planner_hint}\n"
                f"{read_schema_base} with 2–3 moments. ONE idea only — short and speakable."
            )
            read_extra = (
                "This is a SHORT READ lesson — one idea, then Continue. No placeholders.\n"
                "Rules for moments:\n"
                f"{READ_CONCEPT_STRUCTURE_RULES}\n"
                '9. Include at most one "quote" after teaching with "point" moments. '
                "Informational topics may use point moments only.\n"
                f"{READ_SCRIPTING_RULES}\n"
                '10. If you include a "quote", pair it with one "avoid" nearby — one sharp contrast, '
                "never multiple interchangeable quotes.\n"
                '11. Never put "caption" on "point" moments. Do not add meta notes like '
                '"Focus on…" — put teaching into "text" only.'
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
            from app.features.hatch_courses.tutor_enrichments.short_reads import (
                shorten_read_payload,
            )

            parsed = shorten_read_payload(parsed)
            _warn_read_payload_quality(
                parsed,
                context=f"{module_title}/{read_role}/{(planner_hint or topic or '')[:48]}",
            )
            return parsed
        logger.warning(
            "Invalid read payload for %s — skipping placeholder fallback so module stays incomplete",
            module_title,
        )
        return None

    if block_type == "quiz":
        from app.llm_guardrails import deliver_module_quiz

        q = (brief or {}).get("topic") or f"Check your understanding of {module_title}"
        parsed = await _llm_pedagogy_json(
            organization_id,
            module_title=module_title,
            focus="quiz",
            schema=(
                f"{admin_section}\n\n"
                "Return {\"questions\":[{\"question\":\"...\",\"options\":[\"A\",\"B\",\"C\",\"D\"],"
                "\"correct_answer\":0,\"explanation\":\"...\"}]} with 4 or 5 items for: "
                f"{q}"
            ),
        )
        try:
            return deliver_module_quiz(parsed if isinstance(parsed, dict) else {}, topic=module_title)
        except Exception:
            return deliver_module_quiz({}, topic=module_title)

    if block_type.startswith("activity_"):
        # Activity screens need block-specific payloads (rounds, pitches, scenarios, etc.).
        # Fall through to block_registry + generate_single_screen LLM path.
        return None

    if block_type == "module_assessment":
        from hatch.module_assessment.scope_guard import (
            default_trainee_scenario_brief,
            guard_assessment_llm_fields,
            lock_assessment_payload_to_company,
        )

        org_name = company_name(build_full_generation_context(organization_id))
        fallback_brief = default_trainee_scenario_brief(module_title, org_name)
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
                "objection, or close tasks unless this module is about that skill. "
                "The situation MUST be this company's buyers and this module only — never "
                "another company's product or another module's role-play.\n\n"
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
                company_name=org_name,
            )
            payload = standard_assessment(
                module_title,
                guarded["scenarioBrief"],
                guarded["objectives"] or fallback_objectives,
                guarded["certificationQuestions"] or fallback_questions,
            )
            if org_name:
                payload["prospectRole"] = f"Buyer · {org_name} prospect"
            return lock_assessment_payload_to_company(payload, module_title, org_name)
        fallback_payload = standard_assessment(
            module_title,
            fallback_brief,
            fallback_objectives,
            fallback_questions,
        )
        if org_name:
            fallback_payload["prospectRole"] = f"Buyer · {org_name} prospect"
        return lock_assessment_payload_to_company(fallback_payload, module_title, org_name)

    if block_type == "read" and "practice" in str((brief or {}).get("topic", "")).lower():
        return guided_practice(
            ["a realistic buyer with light skepticism"],
            ["explaining clearly", "simplifying when challenged"],
        )

    return None
