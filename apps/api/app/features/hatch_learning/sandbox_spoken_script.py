"""
Sandbox-only spoken coach script generation for /mockcourse.

Isolated from production read-block tutor, content generation, and Objection Handling.
Does not mutate any real course/module content.

Middle beats = VERBATIM sentence splits of the on-screen body.
LLM only generates one opening framing line + one closing line.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from app.features.hatch_ai.llm import openai_chat_json
from app.lib.human_copy import strip_dash_punctuation

logger = logging.getLogger(__name__)

# LLM only writes bookends; never the middle body sentences.
BOOKEND_SYSTEM = """You write TWO short coach-texting lines that bookend a lesson section.

The middle of the spoken thread will be the ORIGINAL body sentences, copied verbatim by the system. You do NOT rewrite those.

You only generate:
1. opening: one short framing line to start (e.g. "Let's talk about pushback.")
2. closing: one short ending line:
   - Prefer a task prompt when the section invites a check/reflection ("Try this. …")
   - Otherwise a forward-pointing transition ("Next up. …" / "Hold that thought. …")

VOICE:
- Second person (you/your). Casual. Warm. Like a coach texting you.
- Everyday words. No hyphens joining words (write "follow up" not "follow-up").
- Never use em dashes (—), en dashes (–), or spaced hyphens as punctuation. Use periods or commas.
- No filler openers, no buzzwords, no "As an AI".
- Each line is ONE short breath, not a paragraph.

OUTPUT JSON only:
{ "opening": "…", "closing": "…" }
"""


def split_body_into_sentences(body: str) -> List[str]:
    """
    Split body text on sentence boundaries — verbatim, nothing dropped or reworded.

    Boundary: . ! or ? followed by whitespace then a capital letter / quote / digit
    (or end of string). Keeps punctuation with each sentence.
    """
    text = (body or "").strip()
    if not text:
        return []

    # Normalize internal whitespace but do not change wording
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n+", " ", text).strip()

    # Split AFTER sentence-ending punctuation when the next token starts a new sentence
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])", text)
    sentences: List[str] = []
    for part in parts:
        s = part.strip()
        if s:
            sentences.append(s)
    return sentences


def _clean_bookend(raw: str) -> str:
    text = (raw or "").strip()
    text = re.sub(r"^[-•*\d.)\s]+", "", text).strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        text = text[1:-1].strip()
    text = strip_dash_punctuation(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _fallback_opening(heading: str) -> str:
    h = (heading or "").strip().rstrip(".")
    if h:
        return f"Let's talk about {h[0].lower() + h[1:]}."
    return "Here's the key idea."


def _fallback_closing(*, has_checkpoint_hint: bool) -> str:
    if has_checkpoint_hint:
        return "Try this. Sit with that for a second, then we'll put it to work."
    return "Hold onto that. We'll build on it next."


async def generate_sandbox_spoken_script(
    *,
    heading: str,
    body: str,
    items: Optional[List[str]] = None,
    lesson_title: Optional[str] = None,
) -> List[str]:
    """
    Build spoken beats: [opening] + verbatim body sentences + [closing].

    Middle beats are a programmatic sentence split — never LLM-rewritten.
    """
    heading = (heading or "").strip()
    body = (body or "").strip()
    if not body and not heading:
        raise ValueError("heading or body required")

    middle = split_body_into_sentences(body)
    if not middle and body:
        middle = [body]

    items_block = ""
    if items:
        cleaned = [str(i).strip() for i in items if str(i).strip()]
        if cleaned:
            items_block = "Bullets on screen:\n" + "\n".join(f"- {i}" for i in cleaned)

    # Hint the model: last section / tip-style content often wants a Try-this close
    has_task_hint = bool(
        re.search(
            r"\b(try|ask yourself|practice|check|next time|put it to work)\b",
            body,
            flags=re.IGNORECASE,
        )
        or items
    )

    user_parts = [
        "Generate ONLY an opening framing line and a closing line for this lesson section.",
        "Do NOT rewrite or return the body sentences — those are split verbatim by the system.",
    ]
    if lesson_title:
        user_parts.append(f"Lesson title: {lesson_title.strip()}")
    if heading:
        user_parts.append(f"Section heading: {heading}")
    user_parts.append(f"On-screen body (for context only — do not rewrite):\n{body}")
    if items_block:
        user_parts.append(items_block)
    user_parts.append(
        "Closing preference: "
        + (
            "end with a short Try this — … task prompt."
            if has_task_hint
            else "end with a short forward-pointing transition (not a forced quiz)."
        )
    )
    user_parts.append('Return JSON: { "opening": "...", "closing": "..." }')

    opening = _fallback_opening(heading)
    closing = _fallback_closing(has_checkpoint_hint=has_task_hint)

    try:
        raw: Dict[str, Any] = await openai_chat_json(
            BOOKEND_SYSTEM,
            "\n\n".join(user_parts),
            temperature=0.5,
            timeout=30.0,
        )
        o = _clean_bookend(str(raw.get("opening") or ""))
        c = _clean_bookend(str(raw.get("closing") or ""))
        if o:
            opening = o
        if c:
            closing = c
    except Exception:
        logger.exception("sandbox spoken bookend generation failed; using fallbacks")

    beats: List[str] = []
    if opening:
        beats.append(opening)
    beats.extend(middle)
    if closing:
        beats.append(closing)
    return beats


def beats_to_spoken_script(beats: List[str]) -> str:
    """Join beats for any consumer that still wants a single string (display fallback)."""
    return " ".join(b.strip() for b in beats if b.strip())
