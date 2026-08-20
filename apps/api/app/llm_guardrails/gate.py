"""The door: nothing ships until shape + fast checks pass.

Callers:
  deliver_module_quiz(...)     — Hatch module MCQ blocks
  deliver_assessment_quiz(...) — end-of-module quiz config
  deliver_course_script(...)   — video narration word count
  ensure_voice_prompt(...)     — buyer system prompt (repairs when possible)
"""

from __future__ import annotations

from typing import Any, Iterable, Optional

from app.llm_guardrails.constants import COURSE_SCRIPT_MAX_WORDS, COURSE_SCRIPT_MIN_WORDS
from app.llm_guardrails.failures import CheckFailure, GuardrailFailure
from app.llm_guardrails.fast_checks import (
    check_course_script_word_count,
    check_voice_prompt,
    word_count,
)
from app.llm_guardrails.quiz_payload import deliver_assessment_quiz, deliver_module_quiz


def deliver_course_script(
    narrations: Iterable[str],
    *,
    min_words: int = COURSE_SCRIPT_MIN_WORDS,
    max_words: int = COURSE_SCRIPT_MAX_WORDS,
    hard: bool = True,
) -> int:
    """Return word count. Raise if hard=True and the script is out of band."""
    texts = [str(n or "") for n in narrations]
    failures = check_course_script_word_count(texts, min_words=min_words, max_words=max_words)
    if failures and hard:
        raise GuardrailFailure(
            "course_script", failures, raw={"words": word_count(" ".join(texts))}
        )
    return word_count(" ".join(texts))


def _section(title: str, items: list[str]) -> str:
    lines = [f"## {title}"]
    for item in items:
        lines.append(f"- {item}")
    return "\n".join(lines)


def ensure_voice_prompt(
    prompt: str,
    *,
    objection_triggers: Optional[list[str]] = None,
    scenario_goals: Optional[list[str]] = None,
) -> str:
    """Inject missing objection/goal blocks, then re-check. Never ship a hollow buyer."""
    objs = [str(x).strip() for x in (objection_triggers or []) if str(x).strip()]
    goals = [str(x).strip() for x in (scenario_goals or []) if str(x).strip()]
    body = (prompt or "").strip()

    if not objs:
        objs = [
            "Price feels high for the current budget",
            "Need to compare other options first",
            "Timing is not a priority this quarter",
        ]
    if not goals:
        goals = [
            "Uncover the real blocker",
            "Confirm next step and owner",
            "Keep the conversation on the buyer's terms",
        ]

    failures = check_voice_prompt(body, objection_triggers=objs, scenario_goals=goals)
    fields = {f.field for f in failures}

    extras: list[str] = []
    if "objection_triggers" in fields:
        extras.append(_section("OBJECTION TRIGGERS", objs))
    if "scenario_goals" in fields:
        extras.append(
            _section(
                "SCENARIO GOALS (the sales rep is trying to achieve these — you are NOT)",
                goals,
            )
        )

    if extras:
        body = f"{body}\n\n" + "\n\n".join(extras)

    leftover = check_voice_prompt(body, objection_triggers=objs, scenario_goals=goals)
    if leftover:
        body = (
            f"{body}\n\n"
            f"{_section('OBJECTION TRIGGERS', objs)}\n\n"
            f"{_section('SCENARIO GOALS (the sales rep is trying to achieve these — you are NOT)', goals)}"
        )
    return body.strip()


def voice_parts_from_metadata(meta: Optional[dict[str, Any]]) -> tuple[list[str], list[str]]:
    """Pull objection triggers and scenario goals off a training session metadata dict."""
    meta = meta or {}
    persona = meta.get("persona") if isinstance(meta.get("persona"), dict) else {}
    objections = (
        meta.get("objection_triggers")
        or meta.get("objections")
        or persona.get("objection_patterns")
        or []
    )
    goals = meta.get("scenario_goals") or meta.get("objectives") or []
    if not isinstance(objections, list):
        objections = [objections] if objections else []
    if not isinstance(goals, list):
        goals = [goals] if goals else []
    return (
        [str(x).strip() for x in objections if str(x).strip()],
        [str(x).strip() for x in goals if str(x).strip()],
    )


__all__ = [
    "CheckFailure",
    "GuardrailFailure",
    "deliver_module_quiz",
    "deliver_assessment_quiz",
    "deliver_course_script",
    "ensure_voice_prompt",
    "voice_parts_from_metadata",
]
