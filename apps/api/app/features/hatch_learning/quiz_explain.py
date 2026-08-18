"""Live why-correct / why-wrong copy for in-lesson MCQ quizzes."""

from __future__ import annotations

import logging
import re
from typing import Any

from app.features.hatch_ai.llm import openai_chat_json
from app.lib.human_copy import strip_dash_punctuation
from app.prompts.hatch.tutor.render import quiz_explain_system

logger = logging.getLogger(__name__)

_GENERIC_FEEDBACK_RE = re.compile(
    r"keeps the buyer in the center|"
    r"invites (a real )?dialogue|"
    r"invites a real conversation|"
    r"skips buyer focus|"
    r"pulls attention off the buyer|"
    r"clear,? customer.?focused,? and conversational|"
    r"review the lesson and try again|"
    r"that'?s the bar|"
    r"lead with buyer language and invite dialogue",
    re.I,
)

_HEADING_PREFIX_RE = re.compile(
    r"^\s*(why this is correct|why it'?s correct|why that is wrong|why that'?s wrong)\s*:\s*",
    re.I,
)


def is_generic_quiz_feedback(raw: str | None) -> bool:
    t = (raw or "").strip()
    if not t:
        return True
    if len(t) < 12:
        return True
    if _GENERIC_FEEDBACK_RE.search(t):
        return True
    low = t.lower()
    if re.match(r"^(right|correct|nice|great|good|yes)\b", low) and len(t) < 90:
        return True
    return False


def strip_quiz_feedback_heading(raw: str) -> str:
    return _HEADING_PREFIX_RE.sub("", (raw or "").strip()).strip()


def grounded_quiz_fallback(
    *,
    question: str,
    chosen: str,
    correct: str,
    is_correct: bool,
) -> str:
    """Offline copy that still names this question and these options. Not a slogan."""
    right = re.sub(r"\s+", " ", (correct or "").strip()).rstrip(".")
    pick = re.sub(r"\s+", " ", (chosen or "").strip()).rstrip(".")
    if is_correct:
        if right:
            return f"Right move here: {right}."
        return "That choice matches what this question is testing."
    if pick and right:
        return f"{pick} misses. Stronger: {right}."
    if right:
        return f"That misses. Stronger: {right}."
    return "That misses what this question is asking."


def _keep_complete(text: str, *, max_chars: int = 400) -> str:
    t = re.sub(r"\s+", " ", (text or "").strip())
    if len(t) <= max_chars:
        return t
    parts = re.findall(r".+?[.!?]+(?:\s|$)|.+$", t)
    out: list[str] = []
    used = 0
    for part in parts:
        s = part.strip()
        if not s:
            continue
        add = len(s) + (1 if out else 0)
        if out and used + add > max_chars:
            break
        out.append(s)
        used += add
    return " ".join(out) or t[:max_chars]


def _clip(text: str, limit: int) -> str:
    t = re.sub(r"\s+", " ", (text or "").strip())
    if len(t) <= limit:
        return t
    return t[:limit].rsplit(" ", 1)[0].rstrip(",;:")


async def explain_quiz_choice(
    *,
    question: str,
    options: list[str],
    correct_index: int,
    chosen_index: int,
    module_title: str = "",
) -> str:
    opts = [str(o).strip() for o in options if str(o).strip()]
    n = len(opts)
    if n < 2:
        return grounded_quiz_fallback(
            question=question,
            chosen="",
            correct="",
            is_correct=False,
        )

    ci = max(0, min(n - 1, int(correct_index)))
    hi = max(0, min(n - 1, int(chosen_index)))
    is_correct = hi == ci
    correct_text = opts[ci]
    chosen_text = opts[hi]
    fallback = grounded_quiz_fallback(
        question=question,
        chosen=chosen_text,
        correct=correct_text,
        is_correct=is_correct,
    )

    labeled = "\n".join(
        f"{i}. {'CORRECT' if i == ci else 'option'} | {opt}"
        for i, opt in enumerate(opts)
    )
    user = (
        f"MODULE: {(module_title or '').strip() or '(this lesson)'}\n"
        f"QUESTION: {_clip(question, 500)}\n"
        f"OPTIONS:\n{labeled}\n"
        f"CORRECT_INDEX: {ci}\n"
        f"CHOSEN_INDEX: {hi}\n"
        f"CHOSEN_TEXT: {_clip(chosen_text, 280)}\n"
        f"CORRECT_TEXT: {_clip(correct_text, 280)}\n"
        f"RESULT: {'correct' if is_correct else 'wrong'}\n"
    )

    try:
        parsed: Any = await openai_chat_json(
            quiz_explain_system(),
            user,
            temperature=0.35,
            timeout=25.0,
        )
    except Exception as e:
        logger.warning("quiz explain LLM failed: %s", e)
        return fallback

    raw = ""
    if isinstance(parsed, dict):
        fb = parsed.get("feedback")
        if isinstance(fb, str):
            raw = fb.strip()
    cleaned = strip_dash_punctuation(strip_quiz_feedback_heading(raw))
    if is_generic_quiz_feedback(cleaned):
        return fallback
    return _keep_complete(cleaned)
