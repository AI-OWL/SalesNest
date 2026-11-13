"""Normalize messy quiz JSON into one learner-facing payload.

Old courses stored a single question at the top level.
New courses store `questions: [5 items]`.
This file speaks both dialects so nothing breaks.
"""

from __future__ import annotations

from typing import Any, Optional

from app.features.hatch_learning.scoring import effective_threshold
from app.llm_guardrails.constants import (
    MODULE_QUIZ_MAX_QUESTIONS,
    MODULE_QUIZ_MIN_QUESTIONS,
    QUIZ_OPTION_COUNT,
)
from app.llm_guardrails.failures import CheckFailure, GuardrailFailure
from app.llm_guardrails.fast_checks import check_assessment_quiz, check_module_quiz
from app.llm_guardrails.shapes.quiz_shape import QuizQuestionShape


def _correct_index(q: dict[str, Any], option_count: int) -> int:
    raw = q.get("correct_answer")
    if raw is None:
        raw = q.get("correctIndex", q.get("correct_index", 0))
    try:
        idx = int(raw)
    except (TypeError, ValueError):
        idx = 0
    if option_count <= 0:
        return 0
    return max(0, min(idx, option_count - 1))


def _explanation(q: dict[str, Any]) -> str:
    return str(
        q.get("explanation") or q.get("feedbackRight") or q.get("feedback_right") or ""
    ).strip()


def _feedback_wrong(q: dict[str, Any], explanation: str) -> str:
    wrong = str(q.get("feedbackWrong") or q.get("feedback_wrong") or "").strip()
    if wrong:
        return wrong
    if explanation:
        return f"That misses. Stronger: {explanation}"
    return ""


def extract_questions(raw: Any) -> list[dict[str, Any]]:
    """Pull a list of question dicts from any quiz payload we have shipped."""
    if raw is None:
        return []
    if isinstance(raw, list):
        return [q for q in raw if isinstance(q, dict)]
    if not isinstance(raw, dict):
        return []
    nested = raw.get("questions")
    if isinstance(nested, list) and nested:
        return [q for q in nested if isinstance(q, dict)]
    # Single-question dialect (legacy quiz / inline_quiz).
    if raw.get("question") or raw.get("scenario"):
        return [raw]
    return []


def normalize_question(q: dict[str, Any]) -> dict[str, Any]:
    options = q.get("options") or []
    if not isinstance(options, list):
        options = []
    cleaned = [str(o).strip() for o in options][:QUIZ_OPTION_COUNT]
    idx = _correct_index(q, len(cleaned))
    question = str(q.get("question") or q.get("scenario") or "").strip()
    explanation = _explanation(q)
    wrong = _feedback_wrong(q, explanation)
    return {
        "question": question,
        "options": cleaned,
        "correct_answer": idx,
        "correctIndex": idx,
        "correct_index": idx,
        "explanation": explanation,
        "feedbackRight": explanation,
        "feedbackWrong": wrong,
    }


def to_block_payload(questions: list[dict[str, Any]]) -> dict[str, Any]:
    """Canonical quiz block JSON: full set + first-question fields for old clients."""
    normed = [normalize_question(q) for q in questions]
    if not normed:
        return {"questions": []}
    first = normed[0]
    return {
        "questions": normed,
        "question": first["question"],
        "options": first["options"],
        "correctIndex": first["correctIndex"],
        "correct_index": first["correct_index"],
        "correct_answer": first["correct_answer"],
        "explanation": first["explanation"],
        "feedbackRight": first["feedbackRight"],
        "feedbackWrong": first["feedbackWrong"],
    }


def _pad_questions(questions: list[dict[str, Any]], *, topic: str) -> list[dict[str, Any]]:
    """If generation returned too few items, add grounded extras so the floor is met."""
    out = [normalize_question(q) for q in questions if isinstance(q, dict)]
    topic_s = (topic or "this module").strip() or "this module"
    extras = _bank(topic_s)
    seen = {q["question"].lower() for q in out if q.get("question")}
    for extra in extras:
        if len(out) >= MODULE_QUIZ_MIN_QUESTIONS:
            break
        key = extra["question"].lower()
        if key in seen:
            continue
        out.append(normalize_question(extra))
        seen.add(key)
    return out[:MODULE_QUIZ_MAX_QUESTIONS]


def _bank(topic: str) -> list[dict[str, Any]]:
    t = topic
    return [
        {
            "question": f"A buyer asks a vague question about {t}. What do you do first?",
            "options": [
                "Ask one clarifying question about their situation before you pitch",
                "List every feature you can remember",
                "Send a deck and wait",
                "Talk about your quota",
            ],
            "correct_answer": 0,
            "explanation": (
                "A clarifying question keeps the call on their situation. "
                "Feature dumps skip discovery and sound like a pitch."
            ),
        },
        {
            "question": f"The prospect compares you to a competitor during {t}. Best move?",
            "options": [
                "Ask what they liked and what was missing in the other option",
                "Attack the competitor by name",
                "Ignore it and continue your slide",
                "Offer a discount immediately",
            ],
            "correct_answer": 0,
            "explanation": (
                "Asking what they liked and what was missing uncovers the real gap. "
                "Attacking a competitor or discounting early skips that insight."
            ),
        },
        {
            "question": f"You explained {t} and the buyer goes quiet. What next?",
            "options": [
                "Pause, then ask what landed and what still feels unclear",
                "Fill the silence with more product detail",
                "Ask if they can sign this week",
                "End the call to give them space",
            ],
            "correct_answer": 0,
            "explanation": (
                "A short pause plus a check-in lets them think and tell you what is stuck. "
                "More pitching or a close in that silence usually backfires."
            ),
        },
        {
            "question": f"Which line best applies {t} in buyer language?",
            "options": [
                "Name their problem, the outcome you create, then ask if that matches",
                "Read the product spec sheet in order",
                "Say everyone in the industry uses you",
                "Ask them to guess what you do",
            ],
            "correct_answer": 0,
            "explanation": (
                "Problem, outcome, then a check question is speakable and buyer-centered. "
                "Specs and social proof without their context do not prove fit."
            ),
        },
        {
            "question": f"Before a live voice check on {t}, what proves you are ready?",
            "options": [
                "You can explain the idea in your own words and handle light pushback",
                "You memorized a long script word for word",
                "You skipped practice because the call will be easy",
                "You only know internal jargon and feature names",
            ],
            "correct_answer": 0,
            "explanation": (
                "Own-words clarity plus light pushback is what the voice check measures. "
                "Scripts and jargon without buyer language usually fall apart live."
            ),
        },
    ]


def deliver_module_quiz(
    raw: Any,
    *,
    topic: str = "",
    pad_if_short: bool = True,
) -> dict[str, Any]:
    """Schema-normalized quiz that passed the 5-question gate, or raise."""
    questions = [normalize_question(q) for q in extract_questions(raw)]
    if pad_if_short and len(questions) < MODULE_QUIZ_MIN_QUESTIONS:
        questions = _pad_questions(questions, topic=topic)
    failures = check_module_quiz(questions)
    if failures:
        raise GuardrailFailure("module_quiz", failures, raw=raw)
    return to_block_payload(questions)


def deliver_assessment_quiz(raw: Any, *, topic: str = "") -> dict[str, Any]:
    questions = [normalize_question(q) for q in extract_questions(raw)]
    if len(questions) < MODULE_QUIZ_MIN_QUESTIONS:
        questions = _pad_questions(questions, topic=topic)
    failures = check_assessment_quiz(questions)
    if failures:
        raise GuardrailFailure("assessment_quiz", failures, raw=raw)
    payload = to_block_payload(questions)
    if isinstance(raw, dict):
        payload["pass_threshold"] = effective_threshold(raw.get("pass_threshold") or 0.8)
        payload["max_attempts"] = int(raw.get("max_attempts") or 3)
    else:
        payload["pass_threshold"] = 0.8
        payload["max_attempts"] = 3
    return payload


def shape_to_raw(questions: list[QuizQuestionShape]) -> dict[str, Any]:
    return {
        "questions": [
            {
                "question": q.question,
                "options": list(q.options),
                "correct_answer": q.correct_answer,
                "explanation": q.explanation,
            }
            for q in questions
        ]
    }


def first_failure_message(exc: GuardrailFailure) -> str:
    if not exc.failures:
        return str(exc)
    f: Optional[CheckFailure] = exc.failures[0]
    return f"{f.field}: {f.message}" if f else str(exc)
