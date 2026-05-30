"""
DNA + admin Q&A grounded content for custom courses using Sales Ramp pedagogy.
Uses chunked prompts (same pattern as new-hire bundles).
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.ai_orchestrator.hatch.company_dna.context_chunks import build_chunked_prompt
from app.ai_orchestrator.hatch.new_hire_bundles.shared import (
    examples_lesson,
    guided_practice,
    sections_lesson,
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
        role = classify_read_screen(block_flow, block_index)
        topic = lesson_topic_for_read_index(lesson_topics, block_flow, block_index)
        planner_hint = (brief or {}).get("topic", topic)

        if role == "examples":
            parsed = await _llm_pedagogy_json(
                organization_id,
                module_title=module_title,
                focus="examples",
                schema=(
                    f"{admin_section}\n\n"
                    f'Return {{"cards":[{{"label":"Good","quote":"...","why":"..."}},'
                    f'{{"label":"Bad","quote":"...","why":"..."}}]}} with 2-4 cards for «{module_title}».'
                ),
                extra="Good/bad must be short, conversational, company-specific.",
            )
            cards = (parsed or {}).get("cards") if isinstance(parsed, dict) else None
            if isinstance(cards, list) and cards:
                return examples_lesson("Examples", "Examples", cards[:4])
            return examples_lesson(
                "Examples",
                "Examples",
                [
                    {
                        "label": "Good",
                        "quote": "We help teams like yours shorten ramp with practice before live calls.",
                        "why": "Clear, simple, buyer-focused.",
                    },
                    {
                        "label": "Bad",
                        "quote": "We leverage innovative synergistic enablement infrastructures.",
                        "why": "Buzzwords — buyer tunes out.",
                    },
                ],
            )

        parsed = await _llm_pedagogy_json(
            organization_id,
            module_title=module_title,
            focus=topic[:80],
            schema=(
                f"{admin_section}\n\n"
                f"Lesson topic: {planner_hint}\n"
                'Return {"sections":[{"heading":"...","body":"2-4 sentences reps can use on a call","items":[]}]} '
                "with exactly 3 or 4 sections. Each body must be substantive (80+ chars). "
                "Include at least one section contrasting what a strong rep says vs a weak rep."
            ),
            extra="This is a READ lesson — reps will study it before practice. No placeholders.",
        )
        sections = (parsed or {}).get("sections") if isinstance(parsed, dict) else None
        if isinstance(sections, list) and sections:
            cleaned = []
            for sec in sections[:6]:
                if not isinstance(sec, dict):
                    continue
                body = str(sec.get("body") or "").strip()
                heading = str(sec.get("heading") or "").strip()
                if len(body) < 40 and not heading:
                    continue
                cleaned.append(sec)
            if len(cleaned) >= 2:
                return sections_lesson(
                    topic[:120] or module_title,
                    f"Lesson {block_index}",
                    cleaned,
                )
        return sections_lesson(
            topic[:120] or module_title,
            "Lesson",
            [
                {
                    "heading": planner_hint or topic or module_title,
                    "body": (
                        f"In this lesson you will learn how top reps at your company handle "
                        f"«{planner_hint or topic}» on live calls — with language pulled from your "
                        f"Company DNA, not generic scripts."
                    ),
                    "items": [],
                },
                {
                    "heading": "On the call",
                    "body": (
                        "Lead with the buyer's situation, name one concrete outcome your solution enables, "
                        "and check understanding before moving on. If the buyer pushes back, pause and "
                        "reflect their words before responding."
                    ),
                    "items": [],
                },
                {
                    "heading": "Strong vs weak",
                    "body": (
                        "Strong reps sound like partners — short sentences, buyer's words echoed back. "
                        "Weak reps feature-dump and use jargon the buyer did not use."
                    ),
                    "items": [],
                },
            ],
        )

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
        parsed = await _llm_pedagogy_json(
            organization_id,
            module_title=module_title,
            focus="guided practice",
            schema=(
                f"{admin_section}\n\n"
                f'Return {{"scenario":"buyer situation","prompts":["rep action 1","rep action 2"],'
                f'"tips":["coaching tip"]}} for guided practice on «{module_title}».'
            ),
        )
        if isinstance(parsed, dict) and parsed.get("scenario"):
            return guided_practice(
                [str(parsed.get("scenario") or "a realistic buyer")],
                [str(p) for p in (parsed.get("prompts") or [])[:4] if str(p).strip()]
                or ["respond clearly", "stay buyer-focused"],
            )
        return None  # fall back to block_registry generator

    if block_type == "module_assessment":
        parsed = await _llm_pedagogy_json(
            organization_id,
            module_title=module_title,
            focus="certification",
            schema=(
                f"{admin_section}\n\n"
                'Return {"scenarioBrief":"...","objectives":["..."],"certificationQuestions":["..."]}'
            ),
        )
        if isinstance(parsed, dict):
            return standard_assessment(
                module_title,
                str(parsed.get("scenarioBrief") or f"Live certification for {module_title}."),
                list(parsed.get("objectives") or [])[:5]
                or ["demonstrate clarity", "stay customer-focused"],
                list(parsed.get("certificationQuestions") or [])[:5]
                or ["What does your company do in simple terms?"],
            )
        return standard_assessment(
            module_title,
            f"Prove readiness on {module_title} in a short live voice conversation.",
            ["clarity", "confidence", "customer focus"],
            ["Walk me through how you would handle this module's core skill on a call."],
        )

    if block_type == "read" and "practice" in str((brief or {}).get("topic", "")).lower():
        return guided_practice(
            ["a realistic buyer with light skepticism"],
            ["explaining clearly", "simplifying when challenged"],
        )

    return None
