"""OpenAI FAQ coach and customer roleplay turns, with grounded fallbacks."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional

from app.core.config import settings
from app.features.hatch_ai.llm import openai_chat_json_sync

logger = logging.getLogger(__name__)


def _facts_blob(lesson: Dict[str, Any], blueprint: Dict[str, Any]) -> str:
    bits = [
        f"Vehicle: {blueprint.get('vehicleQuery')}",
        f"Lesson: {lesson.get('title')}",
        f"Headline: {(lesson.get('learn') or {}).get('headline')}",
        f"Persona: {(lesson.get('practice') or {}).get('persona')}",
        f"Opening: {(lesson.get('practice') or {}).get('openingLine')}",
        "Guardrails: " + "; ".join((lesson.get("practice") or {}).get("guardrails") or []),
        "Critical fails: "
        + "; ".join((lesson.get("practice") or {}).get("criticalFailRules") or []),
    ]
    for trim in blueprint.get("trims") or []:
        bits.append(
            f"Trim {trim.get('name')}: MSRP {trim.get('msrp')}; {trim.get('powertrain')}; "
            f"MPG {trim.get('mpg')}; {trim.get('notes')}"
        )
    for faq in lesson.get("faqs") or []:
        bits.append(f"FAQ {faq.get('question')} -> {faq.get('answer')}")
    return "\n".join(bits)


def grounded_coach(lesson: Dict[str, Any]) -> Dict[str, Any]:
    faqs = list(lesson.get("faqs") or [])
    return {
        "source": "grounded",
        "faqs": faqs,
        "coachNote": "Read the likely questions first, then roleplay by voice or typing.",
    }


def coach_lesson(lesson: Dict[str, Any], blueprint: Dict[str, Any]) -> Dict[str, Any]:
    fallback = grounded_coach(lesson)
    if not (getattr(settings, "OPENAI_API_KEY", None) or "").strip():
        return fallback
    try:
        parsed = openai_chat_json_sync(
            system=(
                "You coach car sales reps. Return JSON with keys faqs (array of "
                "{kind, question, answer, sayThis}) and coachNote. "
                "Use only the supplied facts. Never invent APR, incentives, destination dollars, "
                "competitor numbers, or equipment. kind is faq or objection. "
                "sayThis is one customer-language sentence the rep can speak."
            ),
            user=_facts_blob(lesson, blueprint),
            temperature=0.3,
            timeout=35.0,
        )
        faqs = parsed.get("faqs") if isinstance(parsed, dict) else None
        if not isinstance(faqs, list) or not faqs:
            return fallback
        originals = {
            str(row.get("question") or "").strip().lower(): row
            for row in (lesson.get("faqs") or [])
            if isinstance(row, dict)
        }
        clean = []
        for item in faqs[:8]:
            if not isinstance(item, dict):
                continue
            question = str(item.get("question") or "").strip()
            answer = str(item.get("answer") or "").strip()
            if not question or not answer:
                continue
            kind = item.get("kind") if item.get("kind") in ("faq", "objection") else "faq"
            original = originals.get(question.lower())
            if original and original.get("kind") in ("faq", "objection"):
                kind = original["kind"]
            clean.append(
                {
                    "kind": kind,
                    "question": question,
                    "answer": answer,
                    "sayThis": str(item.get("sayThis") or "").strip() or None,
                }
            )
        if not clean:
            return fallback
        if not any(item["kind"] == "objection" for item in clean):
            for row in lesson.get("faqs") or []:
                if not isinstance(row, dict) or row.get("kind") != "objection":
                    continue
                question = str(row.get("question") or "").strip()
                answer = str(row.get("answer") or "").strip()
                if question and answer:
                    clean.append(
                        {
                            "kind": "objection",
                            "question": question,
                            "answer": answer,
                            "sayThis": str(row.get("sayThis") or "").strip() or None,
                        }
                    )
        return {
            "source": "openai",
            "faqs": clean,
            "coachNote": str(parsed.get("coachNote") or fallback["coachNote"]),
        }
    except Exception:
        logger.exception("course coach OpenAI fallback")
        return fallback


def _fallback_turn(lesson: Dict[str, Any], messages: List[Dict[str, str]]) -> Dict[str, Any]:
    opening = (lesson.get("practice") or {}).get("openingLine") or "Tell me about this car."
    faqs = lesson.get("faqs") or []
    rep_turns = [m for m in messages if m.get("role") == "rep"]
    if not messages:
        return {"source": "grounded", "customerLine": opening, "done": False}
    idx = min(len(rep_turns), max(len(faqs) - 1, 0))
    follow = (faqs[idx] or {}).get("question") if faqs else None
    if len(rep_turns) >= 3:
        return {
            "source": "grounded",
            "customerLine": "Okay. What would you show me next on this car?",
            "done": True,
        }
    return {
        "source": "grounded",
        "customerLine": follow or "Can you say that in simpler terms?",
        "done": False,
    }


def customer_turn(
    lesson: Dict[str, Any],
    blueprint: Dict[str, Any],
    messages: List[Dict[str, str]],
) -> Dict[str, Any]:
    fallback = _fallback_turn(lesson, messages)
    if not (getattr(settings, "OPENAI_API_KEY", None) or "").strip():
        return fallback
    history = "\n".join(
        f"{row.get('role')}: {row.get('content')}" for row in messages[-8:] if row.get("content")
    )
    try:
        parsed = openai_chat_json_sync(
            system=(
                "You are a car shopper in a sales roleplay. Return JSON "
                "{customerLine, done}. Stay in character. Ask one short question or objection. "
                "Do not invent prices, APRs, or incentives for the salesperson. "
                "If the rep already handled the concern, you may accept and set done true."
            ),
            user=_facts_blob(lesson, blueprint) + "\n\nConversation:\n" + (history or "(start)"),
            temperature=0.6,
            timeout=35.0,
        )
        line = str((parsed or {}).get("customerLine") or "").strip()
        if not line:
            return fallback
        return {
            "source": "openai",
            "customerLine": line[:400],
            "done": bool((parsed or {}).get("done")),
        }
    except Exception:
        logger.exception("course roleplay OpenAI fallback")
        return fallback


def find_lesson(blueprint: Dict[str, Any], lesson_id: str) -> Optional[Dict[str, Any]]:
    for module in blueprint.get("modules") or []:
        for lesson in module.get("lessons") or []:
            if str(lesson.get("id")) == lesson_id:
                return lesson
    return None
