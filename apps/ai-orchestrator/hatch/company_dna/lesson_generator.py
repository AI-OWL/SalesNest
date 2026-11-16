"""
Generate Company Information module screens from Company Information + web context.

One structured LLM call produces lesson 1, examples, quiz, lesson 2, and certification
brief — then maps to Hatch block payloads. Falls back to heuristics when LLM fails.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_ai.llm import openai_chat_json

from hatch.coach_voice import COACH_FULL_CONTRACT, COACH_QUIZ_FEEDBACK

from .context_chunks import build_chunked_prompt

logger = logging.getLogger(__name__)

COMPANY_DNA_BLOCK_TYPES = frozenset(
    {
        "read_company_who_we_are",
        "read_company_examples",
        "read_company_mission_values",
        "quiz",
        "module_assessment",
    }
)

_BUNDLE_CACHE: Dict[str, Dict[str, Any]] = {}


def _company_name_from_ctx(ctx: str) -> str:
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            return line.replace("COMPANY:", "").strip() or "your company"
    return "your company"


def _heuristic_who_we_are(name: str, ctx: str) -> Dict[str, Any]:
    return _with_paginated_sections({
        "title": "Lesson 1 — Who We Are",
        "lessonLabel": "Lesson 1",
        "adminCustomizationArea": True,
        "columns": [
            {
                "heading": "Company Introduction",
                "introduceLabel": "Introduce:",
                "introduceItems": [
                    "company background",
                    "what the company does",
                    "industry / category",
                    "how the company operates",
                ],
                "body": _clip_ctx_summary(ctx, name, "background and positioning"),
                "adminCustomizationArea": True,
            },
            {
                "heading": "What The Company Does",
                "explainLabel": "Explain:",
                "explainItems": ["products", "services", "solutions", "business model"],
                "focusLabel": "Focus on:",
                "focusItems": ["clarity", "simplicity", "communication"],
                "body": _clip_ctx_summary(ctx, name, "offer and business model"),
                "adminCustomizationArea": True,
            },
            {
                "heading": "How The Company Helps Customers",
                "explainLabel": "Explain:",
                "explainItems": [
                    "customer outcomes",
                    "value creation",
                    "customer experience",
                ],
                "body": _clip_ctx_summary(ctx, name, "customer outcomes"),
                "adminCustomizationArea": True,
            },
        ],
    })


def _clip_ctx_summary(ctx: str, name: str, topic: str) -> str:
    snippet = (ctx or "")[:600].replace("\n", " ")
    if len(snippet) < 40:
        return (
            f"Use your Company Information profile to describe how {name} shows up for buyers "
            f"around {topic}. Admins can customize this section."
        )
    return f"{snippet}… Admins can refine this copy in the lesson editor."


def _heuristic_examples(name: str) -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 1",
        "cards": [
            {
                "topic": "What we do",
                "prospectQuestion": "What does your company do?",
                "goodResponse": (
                    f"We help teams ramp sales reps faster with {name}'s training — "
                    "AI practice and onboarding so reps sound ready on real calls."
                ),
                "goodWhyItems": [
                    "clear",
                    "conversational",
                    "easy to understand",
                    "customer-focused",
                ],
                "badResponse": (
                    "Our organization leverages innovative onboarding infrastructures "
                    "to optimize workforce enablement."
                ),
                "badWhyItems": [
                    "overly corporate",
                    "difficult to understand",
                    "lacks clarity",
                ],
            },
            {
                "topic": "Mission & values",
                "prospectQuestion": "What does your company stand for?",
                "goodResponse": (
                    f"Our mission is to help revenue teams show up confident and prepared "
                    f"before they talk to real buyers — through practice that mirrors {name}'s "
                    "actual sales motion."
                ),
                "goodWhyItems": [
                    "clear",
                    "conversational",
                    "confident without sounding scripted",
                ],
                "badResponse": (
                    "We strive to leverage scalable onboarding infrastructures and innovative "
                    "sales enablement systems to optimize workforce performance."
                ),
                "badWhyItems": [
                    "overly corporate",
                    "sounds robotic",
                    "unclear customer impact",
                ],
            },
        ],
        "adminCustomizationArea": True,
    }


def _heuristic_mission_values(name: str, ctx: str) -> Dict[str, Any]:
    return {
        "title": "Lesson 2 — Our Mission and Values",
        "lessonLabel": "Lesson 2",
        "adminCustomizationArea": True,
        "learningContentHeading": "Learning Content",
        "learningContentItems": [
            "company mission",
            "company values",
            "standards",
            "customer experience expectations",
        ],
        "body": _clip_ctx_summary(ctx, name, "mission, values, and standards"),
        "sections": [],
    }


def _heuristic_quiz(name: str) -> Dict[str, Any]:
    return {
        "question": f"When a prospect asks what {name} does, what is the best first move?",
        "options": [
            "Lead with a short outcome in buyer language, then ask a question back",
            "List every product feature you can remember",
            "Ask them to read your website",
            "Say you will send a deck later",
        ],
        "correctIndex": 0,
        "feedbackRight": (
            "Why this is correct: a short outcome in buyer language, then a question, "
            "keeps the focus on them and invites dialogue instead of a feature dump."
        ),
        "feedbackWrong": (
            "Why that is wrong: listing features or sending a deck skips discovery. "
            "Lead with their outcome, then ask a question."
        ),
    }


def _heuristic_assessment(name: str) -> Dict[str, Any]:
    return {
        "moduleTitle": "Company Information",
        "scenarioTitle": "Company Information — live voice certification",
        "prospectName": "Jordan",
        "prospectRole": "Curious buyer",
        "scenarioBrief": (
            f"You're calling a curious buyer who wants a clear explanation of {name}. "
            "In plain language, cover what the company does, how it helps customers, and "
            "what makes it valuable. Keep it conversational — they'll ask follow-ups if "
            "you get vague or use jargon."
        ),
        "objectives": [
            "Explain what the company does in one clear sentence",
            "Describe how the company helps customers with a concrete outcome",
            "Articulate what makes the company valuable vs alternatives",
        ],
        "certificationQuestions": [
            "What does your company do?",
            "How does your company help customers?",
            "What makes your company valuable?",
        ],
        "mustExplain": [
            "Who the company is",
            "What the company does",
            "How it helps customers",
        ],
        "aiEvaluates": [
            "Clarity",
            "Simplicity",
            "Professionalism",
            "Confidence",
            "Conversational delivery",
        ],
        "passingScore": 65,
        "durationSeconds": 300,
        "botBehaviors": [
            "ask_follow_up_questions",
            "suggest_simplification",
            "redirect_unclear_explanations",
        ],
    }


def _column_groups_to_sections(columns: list) -> list[dict]:
    """One blog-style CMS section per column (body + bullets together — no stub pages)."""
    sections: list[dict] = []
    for col in columns:
        if not isinstance(col, dict):
            continue
        heading = str(col.get("heading") or "").strip()
        body = str(col.get("body") or "").strip()
        items: list[str] = []
        for items_key in ("introduceItems", "explainItems", "focusItems"):
            raw_items = col.get(items_key) or []
            for x in raw_items:
                t = str(x).strip()
                if t and t not in items:
                    items.append(t)
        if not body and not items:
            continue
        sections.append(
            {
                "heading": heading or "Key idea",
                "body": body,
                "items": items[:8],
            }
        )
    return sections


def _with_paginated_sections(payload: Dict[str, Any]) -> Dict[str, Any]:
    cols = payload.get("columns")
    if isinstance(cols, list) and cols:
        derived = _column_groups_to_sections(cols)
        if derived:
            payload = {**payload, "sections": derived}
    return payload


async def generate_company_dna_bundle(organization_id: UUID) -> Dict[str, Any]:
    """Generate all Company Information block payloads; cached per org for one generation run."""
    cache_key = str(organization_id)
    if cache_key in _BUNDLE_CACHE:
        return _BUNDLE_CACHE[cache_key]

    full_ctx = build_full_generation_context(organization_id)
    name = _company_name_from_ctx(full_ctx)
    ctx_who = build_chunked_prompt(full_ctx, focus="who_we_are")
    ctx_mission = build_chunked_prompt(full_ctx, focus="mission_values")
    ctx_quiz = build_chunked_prompt(full_ctx, focus="quiz")

    from app.prompts.hatch.lessons.render import lesson_writer_system

    system = lesson_writer_system("company_dna")

    user = f"""Company Information (who we are / product):
{ctx_who[:9000]}

Company Information (mission / values / standards):
{ctx_mission[:6000]}

Company Information (quiz grounding):
{ctx_quiz[:4000]}

Write each lesson like a short blog article a new hire can learn from — enough substance to brief a peer, never a stub.

Return JSON:
{{
  "whoWeAre": {{
    "columns": [
      {{
        "heading": "Company Introduction",
        "introduceLabel": "Introduce:",
        "introduceItems": ["4 bullets from context: background, what company does, industry, how it operates"],
        "body": "blog-style opener: 4-6 speakable sentences on who we are, why buyers care, and how reps should introduce us on a live call — specific to this company"
      }},
      {{
        "heading": "What The Company Does",
        "explainLabel": "Explain:",
        "explainItems": ["products", "services", "solutions", "business model — filled from context"],
        "focusLabel": "Focus on:",
        "focusItems": ["clarity", "simplicity", "communication"],
        "body": "4-6 speakable sentences on the offer: what we sell, who pays, and the plain-language pitch a rep can reuse"
      }},
      {{
        "heading": "How The Company Helps Customers",
        "explainLabel": "Explain:",
        "explainItems": ["customer outcomes", "value creation", "customer experience"],
        "body": "4-6 speakable sentences on outcomes: pain → how we help → measurable payoff buyers feel"
      }}
    ]
  }},
  "examples": {{
    "cards": [
      {{
        "topic": "What we do",
        "prospectQuestion": "What does your company do?",
        "goodResponse": "2-3 sentence speakable good answer with a concrete buyer outcome",
        "goodWhyItems": ["clear", "conversational", "customer-focused"],
        "badResponse": "jargon version (1-2 sentences)",
        "badWhyItems": ["overly corporate", "difficult to understand"]
      }},
      {{
        "topic": "Mission & values",
        "prospectQuestion": "What does your company stand for?",
        "goodResponse": "2-3 sentence mission in plain language a rep can say aloud",
        "goodWhyItems": ["clear", "confident", "conversational"],
        "badResponse": "robotic jargon version",
        "badWhyItems": ["overly corporate", "unclear customer impact"]
      }}
    ]
  }},
  "missionValues": {{
    "learningContentItems": ["company mission", "company values", "standards", "customer experience expectations"],
    "body": "blog-style teaching: 2 solid paragraphs (~120-180 words) from DNA on mission, values in action, and how reps represent the brand on calls — speakable, not a stub"
  }},
  "quiz": {{
    "question": "scenario MCQ about explaining the company",
    "options": ["4 options"],
    "correctIndex": 0,
    "feedbackRight": "string",
    "feedbackWrong": "string"
  }},
  "certification": {{
    "scenarioBrief": "trainee-facing: you're calling a buyer — explain who/what/how the company helps in plain language",
    "objectives": ["3 demonstration objectives"],
    "certificationQuestions": ["What does your company do?", "How does your company help customers?", "What makes your company valuable?"],
    "mustExplain": ["Who the company is", "What the company does", "How it helps customers"],
    "aiEvaluates": ["Clarity", "Simplicity", "Professionalism", "Confidence", "Conversational delivery"],
    "prospectName": "string",
    "prospectRole": "string"
  }}
}}

CERTIFICATION scenarioBrief MUST address the sales-rep trainee ("You're calling a buyer who…"),
never the bot ("You are a buyer evaluating…").

{COACH_FULL_CONTRACT}

{COACH_QUIZ_FEEDBACK}
"""

    bundle: Dict[str, Any] = {
        "read_company_who_we_are": _heuristic_who_we_are(name, full_ctx),
        "read_company_examples": _heuristic_examples(name),
        "read_company_mission_values": _heuristic_mission_values(name, full_ctx),
        "quiz": _heuristic_quiz(name),
        "module_assessment": _heuristic_assessment(name),
    }

    try:
        parsed = await openai_chat_json(system, user, temperature=0.28, timeout=90.0)
        if isinstance(parsed, dict):
            _merge_bundle(bundle, parsed, name)
    except Exception as e:
        logger.warning("Company Information bundle LLM failed, using heuristics: %s", e)

    from app.llm_guardrails import deliver_module_quiz

    bundle["quiz"] = deliver_module_quiz(bundle.get("quiz") or {}, topic=name)

    _BUNDLE_CACHE[cache_key] = bundle
    return bundle


def clear_company_dna_bundle_cache(organization_id: Optional[UUID] = None) -> None:
    if organization_id is None:
        _BUNDLE_CACHE.clear()
    else:
        _BUNDLE_CACHE.pop(str(organization_id), None)


def _merge_bundle(bundle: Dict[str, Any], parsed: dict, name: str) -> None:
    who = parsed.get("whoWeAre")
    if isinstance(who, dict) and isinstance(who.get("columns"), list) and len(who["columns"]) >= 2:
        bundle["read_company_who_we_are"] = _with_paginated_sections({
            "title": "Lesson 1 — Who We Are",
            "lessonLabel": "Lesson 1",
            "adminCustomizationArea": True,
            "columns": [
                {**col, "adminCustomizationArea": True}
                for col in who["columns"][:3]
                if isinstance(col, dict)
            ],
        })

    ex = parsed.get("examples")
    if isinstance(ex, dict):
        cards = ex.get("cards")
        if isinstance(cards, list) and cards:
            bundle["read_company_examples"] = {
                "title": "Examples",
                "lessonLabel": "Lesson 1",
                "adminCustomizationArea": True,
                "cards": cards[:3],
            }
        elif ex.get("goodExample"):
            bundle["read_company_examples"] = {
                "title": "Examples",
                "lessonLabel": "Lesson 1",
                "adminCustomizationArea": True,
                "goodExample": str(ex.get("goodExample", "")).strip(),
                "goodWhy": str(ex.get("goodWhy", "")).strip(),
                "badExample": str(ex.get("badExample", "")).strip(),
                "badWhyItems": [
                    str(x).strip() for x in (ex.get("badWhyItems") or [])[:5] if str(x).strip()
                ],
            }

    mv = parsed.get("missionValues")
    if isinstance(mv, dict):
        base_mv = dict(bundle["read_company_mission_values"])
        items = mv.get("learningContentItems")
        if isinstance(items, list) and items:
            base_mv["learningContentItems"] = [str(x).strip() for x in items[:6]]
        body = mv.get("body")
        if isinstance(body, str) and body.strip():
            base_mv["body"] = body.strip()
        if isinstance(mv.get("sections"), list) and mv["sections"]:
            # Keep fuller mission articles — do not collapse to two stub pages.
            base_mv["sections"] = mv["sections"][:4]
        bundle["read_company_mission_values"] = base_mv

    qz = parsed.get("quiz")
    if isinstance(qz, dict) and (qz.get("question") or qz.get("questions")):
        from app.llm_guardrails import deliver_module_quiz

        try:
            bundle["quiz"] = deliver_module_quiz(qz, topic=name)
        except Exception:
            pass

    cert = parsed.get("certification")
    if isinstance(cert, dict):
        from hatch.module_assessment.scope_guard import (
            guard_assessment_llm_fields,
            lock_assessment_payload_to_company,
        )

        base = dict(bundle["module_assessment"])
        guarded = guard_assessment_llm_fields(
            "company_dna",
            candidate_brief=str(cert["scenarioBrief"]).strip() if cert.get("scenarioBrief") else None,
            fallback_brief=str(base.get("scenarioBrief") or ""),
            candidate_objectives=cert.get("objectives") if isinstance(cert.get("objectives"), list) else None,
            fallback_objectives=list(base.get("objectives") or []),
            candidate_questions=(
                cert.get("certificationQuestions")
                if isinstance(cert.get("certificationQuestions"), list)
                else None
            ),
            fallback_questions=list(base.get("certificationQuestions") or []),
            company_name=name,
        )
        base["scenarioBrief"] = guarded["scenarioBrief"]
        if guarded["objectives"]:
            base["objectives"] = guarded["objectives"]
        if guarded["certificationQuestions"]:
            base["certificationQuestions"] = guarded["certificationQuestions"]
        if cert.get("prospectName"):
            base["prospectName"] = str(cert["prospectName"]).strip()
        if cert.get("prospectRole"):
            base["prospectRole"] = str(cert["prospectRole"]).strip()
        for key in ("mustExplain", "aiEvaluates"):
            arr = cert.get(key)
            if isinstance(arr, list) and arr:
                base[key] = [str(x).strip() for x in arr[:8]]
        bundle["module_assessment"] = lock_assessment_payload_to_company(base, "Company Information", name)


async def payload_for_company_dna_block(
    organization_id: UUID,
    block_type: str,
) -> Optional[Dict[str, Any]]:
    if block_type not in COMPANY_DNA_BLOCK_TYPES:
        return None
    bundle = await generate_company_dna_bundle(organization_id)
    return bundle.get(block_type)
