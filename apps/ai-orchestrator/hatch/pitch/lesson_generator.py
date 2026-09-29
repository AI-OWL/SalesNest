"""
Generate Module 4 — Your Pitch from Company Information + pitch pedagogy wireframes.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.features.company_dna.dna_generation_context import build_full_generation_context
from app.features.hatch_ai.llm import openai_chat_json
from hatch.coach_voice import COACH_FULL_CONTRACT, COACH_QUIZ_FEEDBACK

logger = logging.getLogger(__name__)

PITCH_BLOCK_TYPES = frozenset(
    {
        "read_pitch_structure",
        "read_pitch_examples",
        "read_pitch_practice_intro",
        "read_pitch_delivery",
        "read_pitch_delivery_examples",
        "read_pitch_delivery_practice",
        "read_pitch_customer_focus",
        "read_pitch_customer_examples",
        "read_pitch_engagement_practice",
        "activity_pitch_judge",
        "activity_so_what",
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


def _guided_practice(
    simulates: list[str],
    practices: list[str],
    *,
    coaching: bool = True,
) -> Dict[str, Any]:
    return {
        "title": "Guided Practice",
        "learningContentHeading": "The AI simulates:",
        "learningContentItems": simulates,
        "sections": [{"heading": "The rep practices:", "items": practices, "body": ""}],
        "body": "Coaching enabled." if coaching else "",
        "adminCustomizationArea": False,
    }


def _heuristic_structure(name: str) -> Dict[str, Any]:
    return {
        "title": "Lesson 1 — Pitch Structure",
        "lessonLabel": "Lesson 1",
        "learningContentHeading": "Learning Content",
        "learningContentItems": [
            "who you are",
            "who you help",
            "how you help",
            "why you're reaching out",
            "a natural transition into conversation",
        ],
        "sections": [
            {
                "heading": "Strong reps keep pitches:",
                "items": ["concise", "customer-focused", "conversational", "easy to understand"],
                "body": "",
            },
            {
                "heading": "Admins can customize:",
                "items": [
                    "approved pitch structure",
                    "approved intro language",
                    "company-specific messaging",
                ],
                "body": "",
            },
            {
                "heading": "Avoid:",
                "items": [
                    "overexplaining",
                    "information dumping",
                    "rushing through the pitch",
                ],
                "body": "",
            },
        ],
        "body": f"Use {name}'s Company Information to keep opens specific and buyer-relevant.",
        "adminCustomizationArea": True,
    }


def _heuristic_pitch_examples(name: str) -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 1",
        "adminCustomizationArea": True,
        "cards": [
            {
                "topic": "Opening pitch",
                "prospectQuestion": "Rep opens the call",
                "goodResponse": (
                    f"Hey Sarah, this is Alex with {name}. We work with sales teams that want to "
                    "improve onboarding consistency and help reps feel more prepared before live "
                    "conversations. I wanted to see what your current onboarding process looks like today."
                ),
                "goodWhyItems": [
                    "conversational",
                    "concise",
                    "creates curiosity",
                    "introduces value naturally",
                ],
                "badResponse": (
                    f"Hello sir, my name is Alex and I'm calling from {name}, an advanced artificial "
                    "intelligence onboarding and workforce optimization platform designed to improve "
                    "organizational sales performance."
                ),
                "badWhyItems": [
                    "overly formal",
                    "robotic",
                    "sounds scripted",
                    "difficult to connect with",
                ],
            },
        ],
    }


def _heuristic_delivery() -> Dict[str, Any]:
    return {
        "title": "Lesson 3 — Tone, Pacing & Delivery",
        "lessonLabel": "Lesson 3",
        "sections": [
            {
                "heading": "Strong delivery is:",
                "items": [
                    "calm",
                    "confident",
                    "conversational",
                    "paced appropriately",
                    "easy to follow",
                ],
                "body": (
                    "Customers respond better to reps who sound natural, composed, confident, and engaged."
                ),
            },
            {
                "heading": "Avoid:",
                "items": [
                    "sounding rushed",
                    "monotone delivery",
                    "robotic communication",
                    "sounding overly scripted",
                ],
                "body": "",
            },
            {
                "heading": "Strong reps focus on:",
                "items": ["pacing", "confidence", "energy", "clarity", "conversational flow"],
                "body": "",
            },
        ],
        "adminCustomizationArea": True,
    }


def _heuristic_delivery_examples() -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 3",
        "cards": [
            {
                "topic": "Delivery",
                "prospectQuestion": "How the rep sounds",
                "goodResponse": (
                    "The rep speaks clearly, pauses naturally, sounds relaxed, and communicates "
                    "confidently without rushing."
                ),
                "goodWhyItems": [
                    "easy to follow",
                    "sounds natural",
                    "creates trust",
                    "conversational delivery",
                ],
                "badResponse": (
                    "The rep rushes through the pitch quickly and sounds like they are reading from a script."
                ),
                "badWhyItems": [
                    "difficult to follow",
                    "sounds robotic",
                    "weak engagement",
                    "reduces trust",
                ],
            },
        ],
    }


def _heuristic_customer_focus() -> Dict[str, Any]:
    return {
        "title": "Lesson 4 — Keeping the Pitch Customer-Focused",
        "lessonLabel": "Lesson 4",
        "sections": [
            {
                "heading": "Strong pitches focus on:",
                "items": [
                    "customer problems",
                    "customer goals",
                    "customer priorities",
                    "customer relevance",
                ],
                "body": "",
            },
            {
                "heading": "Weak pitches focus too heavily on:",
                "items": [
                    "the company",
                    "product features",
                    "long explanations",
                    "unnecessary information",
                ],
                "body": "",
            },
            {
                "heading": "Strong reps keep the customer engaged by:",
                "items": [
                    "making the conversation relevant",
                    "asking questions",
                    "creating curiosity",
                    "avoiding speeches",
                ],
                "body": "",
            },
        ],
        "adminCustomizationArea": True,
    }


def _heuristic_customer_examples() -> Dict[str, Any]:
    return {
        "title": "Examples",
        "lessonLabel": "Lesson 4",
        "cards": [
            {
                "topic": "Customer-focused open",
                "prospectQuestion": "Rep opens",
                "goodResponse": (
                    "A lot of teams we speak with struggle with onboarding consistency and getting "
                    "new reps fully prepared before live conversations. How has onboarding been for "
                    "your team recently?"
                ),
                "goodWhyItems": [
                    "customer-focused",
                    "conversational",
                    "creates engagement",
                    "transitions naturally into discovery",
                ],
                "badResponse": "Let me tell you everything our platform offers before we continue.",
                "badWhyItems": [
                    "self-focused",
                    "overwhelming",
                    "poor engagement",
                    "not conversational",
                ],
            },
        ],
    }


def _heuristic_pitch_judge(name: str) -> Dict[str, Any]:
    return {
        "pitches": [
            {
                "text": (
                    f"Hey — I'm with {name}. We help sales teams tighten onboarding so new reps "
                    "sound prepared on live calls. Curious what your ramp looks like today?"
                ),
                "isStrong": True,
                "tag": "Strong open",
                "feedback": "Concise, conversational, creates curiosity.",
            },
            {
                "text": (
                    f"Good morning. I represent {name}, a comprehensive enterprise sales "
                    "enablement optimization platform with advanced analytics modules."
                ),
                "isStrong": False,
                "tag": "Weak open",
                "feedback": "Formal, feature-heavy, hard to engage with.",
            },
            {
                "text": (
                    "Teams like yours often lose weeks when new hires ramp slowly — we focus on "
                    "consistent messaging before the first live buyer call. Worth a quick compare?"
                ),
                "isStrong": True,
                "tag": "Strong open",
                "feedback": "Problem-led, specific, invites dialogue.",
            },
            {
                "text": (
                    "I'm calling to schedule a demo of all our product capabilities and pricing tiers."
                ),
                "isStrong": False,
                "tag": "Weak open",
                "feedback": "Self-focused, no permission, sounds scripted.",
            },
        ],
    }


def _heuristic_so_what(name: str) -> Dict[str, Any]:
    return {
        "featurePrompt": f"Explain how {name} helps buyers in one sentence.",
        "soWhatPrompts": [
            "Why should this buyer care right now?",
            "What changes for their team if this works?",
            "What risk do they avoid by acting?",
        ],
    }


def _heuristic_quiz() -> Dict[str, Any]:
    return {
        "question": "Which opening best earns a natural conversation?",
        "options": [
            "Brief intro, who you help, one pain, one curious question",
            "Full product overview in the first 60 seconds",
            "Company history and all major features",
            "Ask for a demo before stating any value",
        ],
        "correctIndex": 0,
        "feedbackRight": "Why this is correct: a short, relevant open invites the buyer to talk instead of pitching at them.",
        "feedbackWrong": "Why that is wrong: long or product heavy opens lose the buyer. Keep it short and invite them to talk.",
    }


# Phrases that expand pitch cert beyond open + value + delivery (reject on LLM merge).
# Scope enforcement lives in hatch.module_assessment.scope_guard (shared across modules).


def _heuristic_assessment(name: str) -> Dict[str, Any]:
    return {
        "moduleTitle": "Your Pitch",
        "scenarioTitle": "Your Pitch — live voice certification",
        "prospectName": "Casey",
        "prospectRole": "Prospective customer",
        "scenarioBrief": (
            "You're calling a skeptical but open buyer for a first conversation. "
            "Introduce yourself naturally, explain what your company does clearly, and "
            "communicate with confidence — without sounding scripted or rushing."
        ),
        "objectives": [
            "Open with a strong, natural introduction",
            "Explain value clearly without sounding scripted",
            "Adapt tone and pacing to the buyer",
        ],
        "certificationQuestions": [
            "Who are you and why are you reaching out?",
            "How do you help teams like mine?",
        ],
        "mustExplain": [
            "Company value in buyer language",
            "Relevance to prospect context",
            "Confident, conversational delivery",
        ],
        "aiEvaluates": [
            "confidence",
            "pacing",
            "tonality",
            "professionalism",
            "communication clarity",
            "conversational flow",
        ],
        "passingScore": 65,
        "durationSeconds": 300,
        "botBehaviors": [
            "ask_follow_up_questions",
            "challenge_scripted_delivery",
        ],
    }


async def generate_pitch_bundle(organization_id: UUID) -> Dict[str, Any]:
    cache_key = str(organization_id)
    if cache_key in _BUNDLE_CACHE:
        return _BUNDLE_CACHE[cache_key]

    full_ctx = build_full_generation_context(organization_id)
    name = _company_name(full_ctx)

    bundle: Dict[str, Any] = {
        "read_pitch_structure": _heuristic_structure(name),
        "read_pitch_examples": _heuristic_pitch_examples(name),
        "read_pitch_practice_intro": _guided_practice(
            [
                "cold introductions",
                "warm introductions",
                "networking-style conversations",
                "inbound lead conversations",
            ],
            [
                "opening conversations",
                "introducing themselves naturally",
                "communicating confidently",
                "creating curiosity",
            ],
        ),
        "read_pitch_delivery": _heuristic_delivery(),
        "read_pitch_delivery_examples": _heuristic_delivery_examples(),
        "read_pitch_delivery_practice": _guided_practice(
            [
                "pacing",
                "confidence",
                "conversational tone",
                "clarity",
                "energy level",
            ],
            ["delivering the same pitch in multiple communication styles"],
        ),
        "read_pitch_customer_focus": _heuristic_customer_focus(),
        "read_pitch_customer_examples": _heuristic_customer_examples(),
        "read_pitch_engagement_practice": _guided_practice(
            [
                "low engagement",
                "distractions",
                "hesitation",
                "curiosity",
            ],
            [
                "keeping the customer engaged",
                "creating relevance",
                "transitioning naturally into questions",
            ],
        ),
        "activity_pitch_judge": _heuristic_pitch_judge(name),
        "activity_so_what": _heuristic_so_what(name),
        "quiz": _heuristic_quiz(),
        "module_assessment": _heuristic_assessment(name),
    }

    from app.prompts.hatch.lessons.render import lesson_writer_system

    system = lesson_writer_system("pitch")

    user = f"""Company Information:
{full_ctx[:12000]}

Return JSON:
{{
  "structure": {{ "learningContentItems": [], "sections": [] }},
  "pitchExamples": {{ "cards": [good vs bad opening script] }},
  "delivery": {{ "sections": [] }},
  "deliveryExamples": {{ "cards": [] }},
  "customerFocus": {{ "sections": [] }},
  "customerExamples": {{ "cards": [] }},
  "pitchJudge": {{ "pitches": [{{ "text", "isStrong", "tag", "feedback" }}] }},
  "soWhat": {{ "featurePrompt", "soWhatPrompts": [3 strings] }},
  "quiz": {{ "question", "options", "correctIndex", "feedbackRight", "feedbackWrong" }},
  "certification": {{ "scenarioBrief", "objectives", "certificationQuestions" }}
}}

CERTIFICATION SCOPE (strict):
- scenarioBrief: TRAINEE-FACING Situation card copy. Address the sales rep as "you"
  (e.g. "You're calling a skeptical but open buyer…"). Never write "You are a buyer…"
  or instruct the reader to evaluate the rep.
- Single first-call: natural intro, clear company/value explanation, confident delivery.
- Do NOT write multi-scenario briefs (cold call / warm lead / inbound / networking).
- Do NOT mention early resistance, next steps, closing, discovery, or earning a next step.
- objectives: only opening, value clarity, and tone/pacing — no "next step" objectives.
- certificationQuestions: only questions about who they are / how they help — no next-step asks.

{COACH_FULL_CONTRACT}

{COACH_QUIZ_FEEDBACK}
"""

    try:
        parsed = await openai_chat_json(system, user, temperature=0.28, timeout=120.0)
        if isinstance(parsed, dict):
            _merge_bundle(bundle, parsed, name)
    except Exception as e:
        logger.warning("Pitch bundle LLM failed, using heuristics: %s", e)

    from app.llm_guardrails import deliver_module_quiz

    bundle["quiz"] = deliver_module_quiz(bundle.get("quiz") or {}, topic=name)

    _BUNDLE_CACHE[cache_key] = bundle
    return bundle


def clear_pitch_bundle_cache(organization_id: Optional[UUID] = None) -> None:
    if organization_id is None:
        _BUNDLE_CACHE.clear()
    else:
        _BUNDLE_CACHE.pop(str(organization_id), None)


def _merge_bundle(bundle: Dict[str, Any], parsed: dict, name: str) -> None:
    st = parsed.get("structure")
    if isinstance(st, dict):
        base = dict(bundle["read_pitch_structure"])
        items = st.get("learningContentItems")
        if isinstance(items, list) and items:
            base["learningContentItems"] = [str(x).strip() for x in items[:8]]
        if isinstance(st.get("sections"), list) and st["sections"]:
            base["sections"] = st["sections"][:2]
        bundle["read_pitch_structure"] = base

    ex = parsed.get("pitchExamples")
    if isinstance(ex, dict) and isinstance(ex.get("cards"), list) and ex["cards"]:
        bundle["read_pitch_examples"] = {
            "title": "Examples",
            "lessonLabel": "Lesson 1",
            "cards": ex["cards"][:2],
        }

    deliv = parsed.get("delivery")
    if isinstance(deliv, dict) and isinstance(deliv.get("sections"), list) and deliv["sections"]:
        bundle["read_pitch_delivery"] = {
            "title": "Lesson 3 — Tone, Pacing & Delivery",
            "lessonLabel": "Lesson 3",
            "sections": deliv["sections"][:2],
        }

    de = parsed.get("deliveryExamples")
    if isinstance(de, dict) and isinstance(de.get("cards"), list) and de["cards"]:
        bundle["read_pitch_delivery_examples"] = {
            "title": "Examples",
            "lessonLabel": "Lesson 3",
            "cards": de["cards"][:2],
        }

    cf = parsed.get("customerFocus")
    if isinstance(cf, dict) and isinstance(cf.get("sections"), list) and cf["sections"]:
        bundle["read_pitch_customer_focus"] = {
            "title": "Lesson 4 — Keeping the Pitch Customer-Focused",
            "lessonLabel": "Lesson 4",
            "sections": cf["sections"][:2],
        }

    ce = parsed.get("customerExamples")
    if isinstance(ce, dict) and isinstance(ce.get("cards"), list) and ce["cards"]:
        bundle["read_pitch_customer_examples"] = {
            "title": "Examples",
            "lessonLabel": "Lesson 4",
            "cards": ce["cards"][:2],
        }

    pj = parsed.get("pitchJudge")
    if isinstance(pj, dict) and isinstance(pj.get("pitches"), list) and pj["pitches"]:
        bundle["activity_pitch_judge"] = {"pitches": pj["pitches"][:6]}

    sw = parsed.get("soWhat")
    if isinstance(sw, dict):
        base = dict(bundle["activity_so_what"])
        if isinstance(sw.get("featurePrompt"), str) and sw["featurePrompt"].strip():
            base["featurePrompt"] = sw["featurePrompt"].strip()
        prompts = sw.get("soWhatPrompts")
        if isinstance(prompts, list) and len(prompts) >= 3:
            base["soWhatPrompts"] = [str(p).strip() for p in prompts[:3]]
        bundle["activity_so_what"] = base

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
            "pitch",
            candidate_brief=cert.get("scenarioBrief") if isinstance(cert.get("scenarioBrief"), str) else None,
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
        bundle["module_assessment"] = lock_assessment_payload_to_company(base, "Your Pitch", name)


async def payload_for_pitch_block(
    organization_id: UUID,
    block_type: str,
) -> Optional[Dict[str, Any]]:
    if block_type not in PITCH_BLOCK_TYPES:
        return None
    bundle = await generate_pitch_bundle(organization_id)
    return bundle.get(block_type)
