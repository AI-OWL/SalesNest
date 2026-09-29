"""
Generate Module 3 — Understanding Your ICP from Company Information + ICP pedagogy wireframes.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_ai.llm import openai_chat_json
from hatch.coach_voice import COACH_FULL_CONTRACT, COACH_QUIZ_FEEDBACK

logger = logging.getLogger(__name__)

ICP_BLOCK_TYPES = frozenset(
    {
        "read_icp_prospect",
        "read_icp_examples",
        "read_icp_pain",
        "read_icp_emotions",
        "read_icp_pain_examples",
        "read_icp_motivations",
        "read_icp_motivation_examples",
        "read_icp_communication",
        "read_icp_personality_conscientious",
        "read_icp_personality_dominant",
        "read_icp_personality_influencer",
        "read_icp_personality_skeptical",
        "read_icp_personality_steady",
        "quiz",
        "module_assessment",
    }
)

_BUNDLE_CACHE: Dict[str, Dict[str, Any]] = {}


def _company_name(ctx: str) -> str:
    for line in (ctx or "").splitlines():
        if line.startswith("COMPANY:"):
            return line.replace("COMPANY:", "").strip() or "your company"
    return "your company"


def _heuristic_prospect(name: str) -> Dict[str, Any]:
    return {
        "title": "Lesson 1 — Understanding Your Prospect",
        "lessonLabel": "Lesson 1",
        "adminCustomizationArea": True,
        "columns": [
            {
                "heading": "What Is An ICP?",
                "explainLabel": "Explain:",
                "explainItems": [
                    "who the company's ideal customer is",
                    "what industries/customers the company serves",
                    "who is the best fit for the product/service",
                ],
                "focusLabel": "Examples may include:",
                "focusItems": [
                    "company size",
                    "industry",
                    "customer type",
                    "business stage",
                    "demographics",
                ],
                "body": f"Use {name}'s Company Information ICP to define fit clearly.",
                "adminCustomizationArea": True,
            },
            {
                "heading": "Not Every Customer Is The Right Fit",
                "explainLabel": "Explain:",
                "explainItems": [
                    "why qualification matters",
                    "why companies focus on specific customer types",
                    "how stronger fit leads to better outcomes",
                ],
                "body": "Chasing poor-fit accounts wastes pipeline and damages trust.",
                "adminCustomizationArea": True,
            },
            {
                "heading": "Understanding Customer Fit",
                "explainLabel": "Explain:",
                "explainItems": [
                    "common characteristics of ideal customers",
                    "common problems they experience",
                    "common goals they are trying to achieve",
                ],
                "body": "Fit shows up in pains, urgency, and buying signals — not just firmographics.",
                "adminCustomizationArea": True,
            },
        ],
    }


def _heuristic_icp_examples(name: str) -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 1",
        "adminCustomizationArea": True,
        "cards": [
            {
                "topic": "Defining your ICP",
                "prospectQuestion": "Who is your ideal customer?",
                "goodResponse": (
                    f"Our ideal customers are growing sales teams that want to improve onboarding, "
                    f"training consistency, and rep performance — a strong fit for {name}."
                ),
                "goodWhyItems": ["clear", "specific", "easy to understand", "customer-focused"],
                "badResponse": "We help basically anyone who wants to improve their business.",
                "badWhyItems": ["too broad", "unclear", "lacks targeting", "weak positioning"],
            },
        ],
    }


def _heuristic_pain() -> Dict[str, Any]:
    return {
        "title": "Lesson 2 — Customer Pain Points",
        "lessonLabel": "Lesson 2",
        "learningContentHeading": "Common Types Of Customer Pain",
        "learningContentItems": [
            "lost time",
            "inefficiency",
            "poor results",
            "frustration",
            "lack of consistency",
            "financial pain",
            "missed opportunities",
        ],
        "body": "Admins can customize pain themes from your Company's DNA and CRM patterns.",
        "adminCustomizationArea": True,
    }


def _heuristic_emotions() -> Dict[str, Any]:
    return {
        "title": "Lesson 2 — Learning Content Continued",
        "lessonLabel": "Lesson 2",
        "sections": [
            {
                "heading": "Understanding Human Emotions",
                "items": [
                    "frustration",
                    "stress",
                    "uncertainty",
                    "skepticism",
                    "overwhelm",
                    "urgency",
                    "fear",
                    "excitement",
                    "lack of confidence",
                ],
                "body": (
                    "Customers may experience these emotions. Understanding emotions helps reps "
                    "communicate more effectively, build stronger trust, ask better questions, "
                    "and create stronger conversations."
                ),
            },
            {
                "heading": "Emotions Influence Decisions",
                "items": [
                    "pressure",
                    "concern",
                    "frustration",
                    "uncertainty",
                    "urgency",
                ],
                "body": (
                    "Customers may logically explain a problem while emotionally feeling pressure "
                    "or concern. Strong sales reps pay attention to both what customers say and "
                    "how they emotionally communicate it."
                ),
            },
        ],
        "adminCustomizationArea": True,
    }


def _heuristic_pain_examples() -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 2",
        "cards": [
            {
                "topic": "Recognizing frustration",
                "prospectQuestion": (
                    "We've tried a few different systems already and nothing has "
                    "really worked consistently."
                ),
                "goodResponse": (
                    "It sounds like consistency has been frustrating for your team. "
                    "Can you tell me more about what hasn't been working?"
                ),
                "goodWhyItems": [
                    "recognizes frustration",
                    "acknowledges emotion",
                    "asks a follow-up question",
                    "creates trust",
                    "keeps the conversation open",
                ],
                "badResponse": "Well our platform has a lot more features than most systems.",
                "badWhyItems": [
                    "ignores the customer's emotion",
                    "jumps into pitching",
                    "poor listening",
                    "weak conversational awareness",
                ],
            },
        ],
    }


def _heuristic_motivations() -> Dict[str, Any]:
    return {
        "title": "Lesson 3 — Understanding Customer Motivations",
        "lessonLabel": "Lesson 3",
        "learningContentHeading": "Learning Content",
        "learningContentItems": [
            "speed",
            "trust",
            "price",
            "simplicity",
            "support",
            "results",
            "growth",
            "consistency",
            "communication",
            "long-term relationships",
        ],
        "body": (
            "Customers are motivated by different priorities when making decisions. "
            "Strong sales reps listen carefully for what matters most, what the customer "
            "repeatedly focuses on, and what influences decision making."
        ),
        "sections": [
            {
                "heading": "Customer motivations are often revealed through:",
                "items": ["questions", "concerns", "urgency", "tone", "conversation focus"],
                "body": "",
            },
            {
                "heading": "Admins can customize:",
                "items": [
                    "common customer motivations",
                    "common customer priorities",
                    "decision-making patterns",
                    "industry-specific buying behaviors",
                ],
                "body": "",
            },
        ],
        "adminCustomizationArea": True,
    }


def _heuristic_motivation_examples() -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 3",
        "cards": [
            {
                "topic": "Listening for motivation",
                "prospectQuestion": (
                    "We really need something that's easy for our managers to implement quickly."
                ),
                "goodResponse": (
                    "It sounds like simplicity and speed are both important for your team. "
                    "Can you walk me through what implementation has looked like previously?"
                ),
                "goodWhyItems": [
                    "identifies customer motivation",
                    "responds appropriately",
                    "keeps the conversation focused on the customer",
                ],
                "badResponse": (
                    "Our platform has advanced customization and multiple reporting systems."
                ),
                "badWhyItems": [
                    "ignores customer motivation",
                    "shifts focus away from customer priorities",
                    "weak listening",
                ],
            },
        ],
    }


def _personality(
    title: str,
    ordinal: str,
    traits: list[str],
    prioritizes: list[str],
    sounds: list[str],
    tips: list[str],
) -> Dict[str, Any]:
    return {
        "title": title,
        "lessonLabel": "Lesson 4",
        "ordinalLabel": ordinal,
        "traits": traits,
        "oftenPrioritizes": prioritizes,
        "whatThisSoundsLike": sounds,
        "communicationTips": tips,
    }


def _heuristic_communication() -> Dict[str, Any]:
    return {
        "title": "Lesson 4 — Communication Adaptability",
        "lessonLabel": "Lesson 4",
        "learningContentHeading": "Learning Content",
        "learningContentItems": [
            "communicate more effectively",
            "build trust faster",
            "reduce friction",
            "create stronger conversations",
        ],
        "body": (
            "Different people communicate, process information, and make decisions differently. "
            "Strong sales reps learn how to recognize personality traits and adapt communication "
            "accordingly. While every person is different, most customers generally lean toward one "
            "of five communication and decision-making styles."
        ),
        "adminCustomizationArea": True,
    }


def _heuristic_personality_profiles() -> Dict[str, Dict[str, Any]]:
    return {
        "read_icp_personality_conscientious": _personality(
            "The Conscientious",
            "1.",
            [
                "detail-oriented",
                "logical",
                "cautious",
                "process-focused",
                "asks many questions",
            ],
            ["facts", "accuracy", "data", "process", "clarity"],
            [
                "Can you walk me through exactly how this works?",
                "What does implementation look like?",
                "What are the numbers on this?",
                "How long does the process usually take?",
                "I just want to fully understand everything first.",
            ],
            [
                "slow down",
                "provide detail",
                "explain clearly",
                "avoid rushing",
                "answer questions thoroughly",
            ],
        ),
        "read_icp_personality_dominant": _personality(
            "The Dominant",
            "2.",
            [
                "fast-paced",
                "confident",
                "results-focused",
                "straight to the point",
                "decisive",
            ],
            ["efficiency", "speed", "results", "outcomes"],
            [
                "What's the bottom line?",
                "Can this solve the issue or not?",
                "How quickly can we get started?",
                "Just give me the main points.",
                "What kind of results are people seeing?",
            ],
            [
                "be concise",
                "stay focused",
                "avoid overexplaining",
                "communicate clearly and confidently",
            ],
        ),
        "read_icp_personality_influencer": _personality(
            "The Influencer",
            "3.",
            [
                "conversational",
                "relationship-driven",
                "emotionally aware",
                "values trust and connection",
            ],
            ["trust", "relationships", "comfort", "communication", "customer experience"],
            [
                "Tell me a little about your company.",
                "How long have you guys been doing this?",
                "What's support like after we get started?",
                "I just want to make sure we're working with the right people.",
                "Communication is really important to us.",
            ],
            [
                "build rapport",
                "slow the conversation down",
                "communicate naturally",
                "avoid sounding transactional",
            ],
        ),
        "read_icp_personality_skeptical": _personality(
            "The Skeptical Customer",
            "4.",
            [
                "cautious",
                "hesitant",
                "questions intentions",
                "needs reassurance",
                "may challenge information",
            ],
            ["trust", "certainty", "proof", "security"],
            [
                "We've tried something like this before.",
                "How do I know this will actually work?",
                "What makes you different from everyone else?",
                "I'm not trying to waste time or money.",
                "Can you prove the results?",
            ],
            [
                "stay calm",
                "avoid defensiveness",
                "answer confidently",
                "provide clarity",
                "focus on trust building",
            ],
        ),
        "read_icp_personality_steady": _personality(
            "The Steady Customer",
            "5.",
            [
                "patient",
                "values stability",
                "risk-aware",
                "prefers consistency",
                "needs time to decide",
            ],
            ["security", "reliability", "low disruption", "team buy-in"],
            [
                "We need to make sure this works for the whole team.",
                "What does change management look like?",
                "We don't want to disrupt what's already working.",
                "Can we phase this in gradually?",
                "I need time to think it through with my team.",
            ],
            [
                "be patient",
                "provide reassurance",
                "avoid pressure tactics",
                "outline a clear, low-risk path forward",
            ],
        ),
    }


def _heuristic_quiz() -> Dict[str, Any]:
    return {
        "question": "Which statement best describes a strong ideal customer profile?",
        "options": [
            "A specific segment with clear pains, fit signals, and buying context",
            "Anyone with a budget who will take a meeting",
            "The largest companies in every industry",
            "Only prospects who already know our brand",
        ],
        "correctIndex": 0,
        "feedbackRight": "Why this is correct: a specific ICP improves qualification and keeps discovery conversations focused.",
        "feedbackWrong": "Why that is wrong: a vague ICP does not guide discovery. Target enough detail to qualify well.",
    }


def _heuristic_assessment(name: str) -> Dict[str, Any]:
    return {
        "moduleTitle": "Understanding Your ICP",
        "scenarioTitle": "Understanding Your ICP — live voice certification",
        "prospectName": "Jordan",
        "prospectRole": "Business decision-maker",
        "scenarioBrief": (
            "You're calling a business decision-maker who will test whether you understand "
            f"who {name} serves. Be ready to explain the ideal customer, common pains, and "
            "buying motivations in plain language — without slipping into a product pitch."
        ),
        "objectives": [
            "Clearly describe the ideal customer",
            "Explain common customer pain points",
            "Recognize emotional and motivational cues",
            "Communicate with customer-focused language",
        ],
        "certificationQuestions": [
            "Who is our ideal customer and why?",
            "What problems do they typically experience?",
            "How do emotions and motivations show up in sales conversations?",
        ],
        "mustExplain": [
            "Ideal customer profile",
            "Customer pain themes",
            "Buying motivations",
        ],
        "aiEvaluates": [
            "ICP clarity",
            "Pain recognition",
            "Emotional awareness",
            "Motivation listening",
            "Professional communication",
        ],
        "passingScore": 65,
        "durationSeconds": 300,
        "botBehaviors": [
            "ask_follow_up_questions",
            "challenge_vague_icp_answers",
            "coach_active_listening",
        ],
    }


async def generate_icp_bundle(organization_id: UUID) -> Dict[str, Any]:
    cache_key = str(organization_id)
    if cache_key in _BUNDLE_CACHE:
        return _BUNDLE_CACHE[cache_key]

    full_ctx = build_full_generation_context(organization_id)
    name = _company_name(full_ctx)

    personalities = _heuristic_personality_profiles()
    bundle: Dict[str, Any] = {
        "read_icp_prospect": _heuristic_prospect(name),
        "read_icp_examples": _heuristic_icp_examples(name),
        "read_icp_pain": _heuristic_pain(),
        "read_icp_emotions": _heuristic_emotions(),
        "read_icp_pain_examples": _heuristic_pain_examples(),
        "read_icp_motivations": _heuristic_motivations(),
        "read_icp_motivation_examples": _heuristic_motivation_examples(),
        "read_icp_communication": _heuristic_communication(),
        **personalities,
        "quiz": _heuristic_quiz(),
        "module_assessment": _heuristic_assessment(name),
    }

    from app.prompts.hatch.lessons.render import lesson_writer_system

    system = lesson_writer_system("icp")

    user = f"""Company Information:
{full_ctx[:12000]}

Return JSON:
{{
  "prospect": {{ "columns": [3 columns: What Is An ICP, Not Every Customer Is The Right Fit, Understanding Customer Fit] }},
  "icpExamples": {{ "cards": [strong vs weak ICP statement] }},
  "pain": {{ "learningContentItems": [], "body": "" }},
  "emotions": {{ "sections": [Understanding Human Emotions, Emotions Influence Decisions] }},
  "painExamples": {{ "cards": [emotion-aware good vs bad response] }},
  "motivations": {{ "learningContentItems": [], "sections": [], "body": "" }},
  "motivationExamples": {{ "cards": [motivation listening example] }},
  "communication": {{ "body": "", "learningContentItems": [] }},
  "personalities": {{
    "conscientious": {{ "traits": [], "oftenPrioritizes": [], "whatThisSoundsLike": [], "communicationTips": [] }},
    "dominant": {{ }},
    "influencer": {{ }},
    "skeptical": {{ }},
    "steady": {{ }}
  }},
  "quiz": {{ "question", "options": [4], "correctIndex", "feedbackRight", "feedbackWrong" }},
  "certification": {{ "scenarioBrief", "objectives", "certificationQuestions", "prospectName", "prospectRole" }}
}}

CERTIFICATION scenarioBrief MUST address the sales-rep trainee ("You're calling a buyer who…"),
never the bot ("You are a buyer evaluating…"). Keep it scoped to ICP / pains / motivations.

{COACH_FULL_CONTRACT}

{COACH_QUIZ_FEEDBACK}
"""

    try:
        parsed = await openai_chat_json(system, user, temperature=0.28, timeout=120.0)
        if isinstance(parsed, dict):
            _merge_bundle(bundle, parsed, name)
    except Exception as e:
        logger.warning("ICP bundle LLM failed, using heuristics: %s", e)

    from app.llm_guardrails import deliver_module_quiz

    bundle["quiz"] = deliver_module_quiz(bundle.get("quiz") or {}, topic=name)

    _BUNDLE_CACHE[cache_key] = bundle
    return bundle


def clear_icp_bundle_cache(organization_id: Optional[UUID] = None) -> None:
    if organization_id is None:
        _BUNDLE_CACHE.clear()
    else:
        _BUNDLE_CACHE.pop(str(organization_id), None)


def _merge_bundle(bundle: Dict[str, Any], parsed: dict, name: str) -> None:
    p = parsed.get("prospect")
    if isinstance(p, dict) and isinstance(p.get("columns"), list) and len(p["columns"]) >= 2:
        bundle["read_icp_prospect"] = {
            "title": "Lesson 1 — Understanding Your Prospect",
            "lessonLabel": "Lesson 1",
            "adminCustomizationArea": True,
            "columns": [
                {**c, "adminCustomizationArea": True}
                for c in p["columns"][:3]
                if isinstance(c, dict)
            ],
        }

    ex = parsed.get("icpExamples")
    if isinstance(ex, dict) and isinstance(ex.get("cards"), list) and ex["cards"]:
        bundle["read_icp_examples"] = {
            "title": "Examples",
            "lessonLabel": "Lesson 1",
            "adminCustomizationArea": True,
            "cards": ex["cards"][:2],
        }

    pain = parsed.get("pain")
    if isinstance(pain, dict):
        base = dict(bundle["read_icp_pain"])
        items = pain.get("learningContentItems")
        if isinstance(items, list) and items:
            base["learningContentItems"] = [str(x).strip() for x in items[:10]]
        if isinstance(pain.get("body"), str) and pain["body"].strip():
            base["body"] = pain["body"].strip()
        bundle["read_icp_pain"] = base

    emo = parsed.get("emotions")
    if isinstance(emo, dict) and isinstance(emo.get("sections"), list) and emo["sections"]:
        bundle["read_icp_emotions"] = {
            "title": "Lesson 2 — Learning Content Continued",
            "lessonLabel": "Lesson 2",
            "sections": emo["sections"][:2],
            "adminCustomizationArea": True,
        }

    pe = parsed.get("painExamples")
    if isinstance(pe, dict) and isinstance(pe.get("cards"), list) and pe["cards"]:
        bundle["read_icp_pain_examples"] = {
            "title": "Examples",
            "lessonLabel": "Lesson 2",
            "cards": pe["cards"][:2],
        }

    mot = parsed.get("motivations")
    if isinstance(mot, dict):
        base = dict(bundle["read_icp_motivations"])
        items = mot.get("learningContentItems")
        if isinstance(items, list) and items:
            base["learningContentItems"] = [str(x).strip() for x in items[:12]]
        if isinstance(mot.get("body"), str) and mot["body"].strip():
            base["body"] = mot["body"].strip()
        if isinstance(mot.get("sections"), list) and mot["sections"]:
            base["sections"] = mot["sections"][:2]
        bundle["read_icp_motivations"] = base

    me = parsed.get("motivationExamples")
    if isinstance(me, dict) and isinstance(me.get("cards"), list) and me["cards"]:
        bundle["read_icp_motivation_examples"] = {
            "title": "Examples",
            "lessonLabel": "Lesson 3",
            "cards": me["cards"][:2],
        }

    comm = parsed.get("communication")
    if isinstance(comm, dict):
        base = dict(bundle["read_icp_communication"])
        items = comm.get("learningContentItems")
        if isinstance(items, list) and items:
            base["learningContentItems"] = [str(x).strip() for x in items[:8]]
        if isinstance(comm.get("body"), str) and comm["body"].strip():
            base["body"] = comm["body"].strip()
        bundle["read_icp_communication"] = base

    pers = parsed.get("personalities")
    if isinstance(pers, dict):
        _merge_personality(
            bundle,
            pers,
            "conscientious",
            "read_icp_personality_conscientious",
            "1.",
            "The Conscientious",
        )
        _merge_personality(
            bundle, pers, "dominant", "read_icp_personality_dominant", "2.", "The Dominant"
        )
        _merge_personality(
            bundle, pers, "influencer", "read_icp_personality_influencer", "3.", "The Influencer"
        )
        _merge_personality(
            bundle,
            pers,
            "skeptical",
            "read_icp_personality_skeptical",
            "4.",
            "The Skeptical Customer",
        )
        _merge_personality(
            bundle, pers, "steady", "read_icp_personality_steady", "5.", "The Steady Customer"
        )

    qz = parsed.get("quiz")
    if isinstance(qz, dict) and qz.get("question") and isinstance(qz.get("options"), list):
        bundle["quiz"] = {
            "question": str(qz["question"]).strip(),
            "options": [str(o).strip() for o in qz["options"][:4]],
            "correctIndex": int(qz.get("correctIndex") or 0),
            "feedbackRight": str(qz.get("feedbackRight") or "").strip(),
            "feedbackWrong": str(qz.get("feedbackWrong") or "").strip(),
        }

    cert = parsed.get("certification")
    if isinstance(cert, dict):
        from hatch.module_assessment.scope_guard import (
            guard_assessment_llm_fields,
            lock_assessment_payload_to_company,
        )

        base = dict(bundle["module_assessment"])
        guarded = guard_assessment_llm_fields(
            "icp",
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
        for key in ("prospectName", "prospectRole"):
            if cert.get(key):
                base[key] = str(cert[key]).strip()
        bundle["module_assessment"] = lock_assessment_payload_to_company(base, "Understanding Your ICP", name)


def _merge_personality(
    bundle: Dict[str, Any],
    parsed: dict,
    key: str,
    block_type: str,
    ordinal: str,
    title: str,
) -> None:
    data = parsed.get(key)
    if not isinstance(data, dict):
        return
    base = dict(bundle.get(block_type) or _personality(title, ordinal, [], [], [], []))
    for field, target in (
        ("traits", "traits"),
        ("oftenPrioritizes", "oftenPrioritizes"),
        ("whatThisSoundsLike", "whatThisSoundsLike"),
        ("communicationTips", "communicationTips"),
    ):
        arr = data.get(field)
        if isinstance(arr, list) and len(arr) >= 2:
            base[target] = [str(x).strip() for x in arr[:8] if str(x).strip()]
    bundle[block_type] = base


async def payload_for_icp_block(
    organization_id: UUID,
    block_type: str,
) -> Optional[Dict[str, Any]]:
    if block_type not in ICP_BLOCK_TYPES:
        return None
    bundle = await generate_icp_bundle(organization_id)
    return bundle.get(block_type)
