"""Fast Python gates. No LLM. Cheap. Run after JSON is already valid.

Each function returns a list of CheckFailure (empty list = pass).
"""

from __future__ import annotations

import re
from typing import Any, Iterable, Optional

from app.llm_guardrails.constants import (
    ASSESSMENT_QUIZ_MAX_QUESTIONS,
    ASSESSMENT_QUIZ_MIN_QUESTIONS,
    COURSE_SCRIPT_MAX_WORDS,
    COURSE_SCRIPT_MIN_WORDS,
    MODULE_QUIZ_MAX_QUESTIONS,
    MODULE_QUIZ_MIN_QUESTIONS,
    QUIZ_EXPLANATION_MIN_CHARS,
    QUIZ_OPTION_COUNT,
    VOICE_GOAL_MARKERS,
    VOICE_OBJECTION_MARKERS,
)
from app.llm_guardrails.failures import CheckFailure

_WORD_RE = re.compile(r"[A-Za-z0-9']+")


def word_count(text: str) -> int:
    return len(_WORD_RE.findall(text or ""))


def check_quiz_question(q: dict[str, Any], *, index: int) -> list[CheckFailure]:
    prefix = f"questions[{index}]"
    out: list[CheckFailure] = []
    question = str(q.get("question") or "").strip()
    if not question:
        out.append(CheckFailure(f"{prefix}.question", "question text is empty"))

    options = q.get("options")
    if not isinstance(options, list):
        out.append(
            CheckFailure(f"{prefix}.options", "options must be a list", got=type(options).__name__)
        )
        return out
    cleaned = [str(o).strip() for o in options]
    if len(cleaned) != QUIZ_OPTION_COUNT:
        out.append(
            CheckFailure(
                f"{prefix}.options",
                f"need exactly {QUIZ_OPTION_COUNT} options",
                got=len(cleaned),
            )
        )
    if any(not o for o in cleaned):
        out.append(CheckFailure(f"{prefix}.options", "every option must be non-empty"))
    if len(set(o.lower() for o in cleaned if o)) < min(len(cleaned), QUIZ_OPTION_COUNT):
        out.append(CheckFailure(f"{prefix}.options", "options must be unique"))

    answer = q.get("correct_answer")
    if answer is None:
        answer = q.get("correctIndex", q.get("correct_index"))
    try:
        answer_i = int(answer)
    except (TypeError, ValueError):
        out.append(CheckFailure(f"{prefix}.correct_answer", "must be an integer 0-3", got=answer))
        answer_i = -1
    else:
        if answer_i < 0 or answer_i >= len(cleaned):
            out.append(
                CheckFailure(
                    f"{prefix}.correct_answer",
                    "must be the index of exactly one option",
                    got=answer_i,
                )
            )

    explanation = str(
        q.get("explanation") or q.get("feedbackRight") or q.get("feedback_right") or ""
    ).strip()
    if len(explanation) < QUIZ_EXPLANATION_MIN_CHARS:
        out.append(
            CheckFailure(
                f"{prefix}.explanation",
                f"non-empty explanation of at least {QUIZ_EXPLANATION_MIN_CHARS} characters",
                got=len(explanation),
            )
        )
    return out


def check_quiz_set(
    questions: list[dict[str, Any]],
    *,
    min_n: int = MODULE_QUIZ_MIN_QUESTIONS,
    max_n: int = MODULE_QUIZ_MAX_QUESTIONS,
) -> list[CheckFailure]:
    out: list[CheckFailure] = []
    n = len(questions)
    if n < min_n or n > max_n:
        out.append(
            CheckFailure(
                "questions",
                f"need {min_n}–{max_n} questions for this quiz",
                got=n,
            )
        )
    seen: set[str] = set()
    for i, q in enumerate(questions):
        if not isinstance(q, dict):
            out.append(CheckFailure(f"questions[{i}]", "each question must be an object"))
            continue
        out.extend(check_quiz_question(q, index=i))
        key = str(q.get("question") or "").strip().lower()
        if key and key in seen:
            out.append(CheckFailure(f"questions[{i}].question", "duplicate question text"))
        if key:
            seen.add(key)
    return out


def check_module_quiz(questions: list[dict[str, Any]]) -> list[CheckFailure]:
    return check_quiz_set(
        questions, min_n=MODULE_QUIZ_MIN_QUESTIONS, max_n=MODULE_QUIZ_MAX_QUESTIONS
    )


def check_assessment_quiz(questions: list[dict[str, Any]]) -> list[CheckFailure]:
    return check_quiz_set(
        questions, min_n=ASSESSMENT_QUIZ_MIN_QUESTIONS, max_n=ASSESSMENT_QUIZ_MAX_QUESTIONS
    )


def check_course_script_word_count(
    narrations: Iterable[str],
    *,
    min_words: int = COURSE_SCRIPT_MIN_WORDS,
    max_words: int = COURSE_SCRIPT_MAX_WORDS,
) -> list[CheckFailure]:
    total = word_count(" ".join(str(n or "") for n in narrations))
    if total < min_words or total > max_words:
        return [
            CheckFailure(
                "narration",
                f"spoken script must be {min_words}–{max_words} words (about 3 minutes)",
                got=total,
            )
        ]
    return []


def _contains_marker(text: str, markers: tuple[str, ...]) -> bool:
    low = (text or "").lower()
    return any(m in low for m in markers)


def check_voice_prompt(
    prompt: str,
    *,
    objection_triggers: Optional[list[str]] = None,
    scenario_goals: Optional[list[str]] = None,
) -> list[CheckFailure]:
    """Buyer prompt must include objection triggers and scenario goals."""
    out: list[CheckFailure] = []
    body = prompt or ""
    objs = [str(x).strip() for x in (objection_triggers or []) if str(x).strip()]
    goals = [str(x).strip() for x in (scenario_goals or []) if str(x).strip()]

    has_obj_section = _contains_marker(body, VOICE_OBJECTION_MARKERS)
    has_goal_section = _contains_marker(body, VOICE_GOAL_MARKERS)
    has_obj_content = bool(objs) and any(o.lower() in body.lower() for o in objs)
    has_goal_content = bool(goals) and any(g.lower() in body.lower() for g in goals)

    if not (has_obj_section or has_obj_content):
        out.append(
            CheckFailure(
                "objection_triggers",
                "buyer prompt must include objection triggers the persona will raise",
            )
        )
    if not (has_goal_section or has_goal_content):
        out.append(
            CheckFailure(
                "scenario_goals",
                "buyer prompt must include scenario goals for the sales rep",
            )
        )
    return out
