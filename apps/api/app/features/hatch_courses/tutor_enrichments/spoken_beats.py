"""
Spoken coach beats for Hatch read blocks (new course generation).

Middle beats = VERBATIM sentence splits of on-screen body.
LLM only generates opening + closing bookend lines.

Used by ContentGenerator for newly generated read / read_* screens.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)

BOOKEND_SYSTEM = """You write TWO short coach-texting lines that bookend a lesson section.

The middle of the spoken thread will be the ORIGINAL body sentences, copied verbatim by the system — you do NOT rewrite those.

You only generate:
1. opening — one short framing line to start (e.g. "Let's talk about pushback.")
2. closing — one short ending line:
   - Prefer a task prompt when the section invites a check/reflection ("Try this — …")
   - Otherwise a forward-pointing transition ("Next up — …" / "Hold that thought — …")

VOICE:
- Second person (you/your). Casual. Warm. Like a coach texting you.
- Everyday words. No hyphens joining words (write "follow up" not "follow-up").
- No filler openers, no buzzwords, no "As an AI".
- Each line is ONE short breath — not a paragraph.

OUTPUT JSON only:
{ "opening": "…", "closing": "…" }
"""


def is_read_block_type(block_type: str) -> bool:
    bt = (block_type or "").strip().lower()
    return bt == "read" or bt == "reading" or bt.startswith("read_")


def split_body_into_sentences(body: str) -> List[str]:
    text = (body or "").strip()
    if not text:
        return []
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n+", " ", text).strip()
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])", text)
    return [p.strip() for p in parts if p.strip()]


def _clean_bookend(raw: str) -> str:
    text = (raw or "").strip()
    text = re.sub(r"^[-•*\d.)\s]+", "", text).strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        text = text[1:-1].strip()
    return re.sub(r"\s+", " ", text).strip()


def _fallback_opening(heading: str) -> str:
    h = (heading or "").strip().rstrip(".")
    if h:
        return f"Let's talk about {h[0].lower() + h[1:]}."
    return "Here's the key idea."


def _fallback_closing(*, has_checkpoint_hint: bool) -> str:
    if has_checkpoint_hint:
        return "Try this — sit with that for a second, then we'll put it to work."
    return "Hold onto that — we'll build on it next."


async def generate_spoken_beats(
    *,
    heading: str,
    body: str,
    items: Optional[List[str]] = None,
    lesson_title: Optional[str] = None,
) -> List[str]:
    """Build beats: [opening] + verbatim body sentences + [closing]."""
    heading = (heading or "").strip()
    body = (body or "").strip()
    if not body and not heading:
        return []

    middle = split_body_into_sentences(body)
    if not middle and body:
        middle = [body]

    items_block = ""
    if items:
        cleaned = [str(i).strip() for i in items if str(i).strip()]
        if cleaned:
            items_block = "Bullets on screen:\n" + "\n".join(f"- {i}" for i in cleaned)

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
    if body:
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
        logger.exception("spoken bookend generation failed; using fallbacks")

    beats: List[str] = []
    if opening:
        beats.append(opening)
    beats.extend(middle)
    if closing:
        beats.append(closing)
    return beats


def _moments_body(moments: Any) -> str:
    if not isinstance(moments, list):
        return ""
    parts: List[str] = []
    for m in moments:
        if not isinstance(m, dict):
            continue
        for key in ("label", "text", "caption"):
            val = m.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
    return " ".join(parts)


def _paragraph_blocks_body(blocks: Any) -> str:
    if not isinstance(blocks, list):
        return ""
    parts: List[str] = []
    for b in blocks:
        if not isinstance(b, dict):
            continue
        content = b.get("content")
        if isinstance(content, str) and content.strip():
            parts.append(content.strip())
    return " ".join(parts)


def _extract_section_source(section: Dict[str, Any]) -> tuple[str, str, List[str]]:
    heading = ""
    for key in ("heading", "title", "label"):
        val = section.get(key)
        if isinstance(val, str) and val.strip():
            heading = val.strip()
            break

    body = ""
    if isinstance(section.get("body"), str) and section["body"].strip():
        body = section["body"].strip()
    elif isinstance(section.get("text"), str) and section["text"].strip():
        body = section["text"].strip()
    else:
        body = _moments_body(section.get("moments"))

    items: List[str] = []
    raw_items = section.get("items")
    if isinstance(raw_items, list):
        items = [str(i).strip() for i in raw_items if str(i).strip()]

    return heading, body, items


def _payload_already_has_beats(payload: Dict[str, Any]) -> bool:
    top = payload.get("spokenBeats")
    if isinstance(top, list) and len([b for b in top if isinstance(b, str) and b.strip()]) >= 2:
        return True
    for key in ("sections", "reading_sections", "lesson_content"):
        sections = payload.get(key)
        if not isinstance(sections, list):
            continue
        for sec in sections:
            if not isinstance(sec, dict):
                continue
            beats = sec.get("spokenBeats")
            if isinstance(beats, list) and len([b for b in beats if isinstance(b, str) and b.strip()]) >= 2:
                return True
    return False


async def attach_spoken_beats(
    payload: Dict[str, Any],
    *,
    lesson_title: str = "",
) -> Dict[str, Any]:
    """
    Attach spokenBeats to a read-block payload (mutates a shallow copy).

    - Sectioned lessons: each section gets spokenBeats; top-level spokenBeats
      mirrors the first section (convenience for single-page readers).
    - Moments / blocks-only: top-level spokenBeats from combined body.
    """
    if not isinstance(payload, dict):
        return payload
    if _payload_already_has_beats(payload):
        return payload

    out = dict(payload)
    title_hint = ""
    if isinstance(out.get("title"), str):
        title_hint = out["title"].strip()
    lesson = (lesson_title or title_hint or "").strip()

    section_keys = ("sections", "reading_sections", "lesson_content")
    for key in section_keys:
        sections = out.get(key)
        if not isinstance(sections, list) or not sections:
            continue

        new_sections: List[Any] = []
        first_beats: Optional[List[str]] = None
        for sec in sections:
            if not isinstance(sec, dict):
                new_sections.append(sec)
                continue
            sec_out = dict(sec)
            existing = sec_out.get("spokenBeats")
            if isinstance(existing, list) and len(existing) >= 2:
                new_sections.append(sec_out)
                if first_beats is None:
                    first_beats = [str(b).strip() for b in existing if str(b).strip()]
                continue

            heading, body, items = _extract_section_source(sec_out)
            if not body and not heading:
                new_sections.append(sec_out)
                continue

            try:
                beats = await generate_spoken_beats(
                    heading=heading,
                    body=body,
                    items=items or None,
                    lesson_title=lesson or None,
                )
            except Exception:
                logger.exception("attach_spoken_beats section failed")
                beats = []

            if len(beats) >= 2:
                sec_out["spokenBeats"] = beats
                if first_beats is None:
                    first_beats = beats
            new_sections.append(sec_out)

        out[key] = new_sections
        if first_beats and len(first_beats) >= 2 and not out.get("spokenBeats"):
            out["spokenBeats"] = first_beats
        return out

    # Moments-only / blocks-only / tip shapes
    heading = title_hint
    body = _moments_body(out.get("moments"))
    if not body:
        body = _paragraph_blocks_body(out.get("blocks"))
    if not body and isinstance(out.get("body"), str):
        body = out["body"].strip()
    if not body and isinstance(out.get("tips"), list):
        tips = [str(t).strip() for t in out["tips"] if str(t).strip()]
        body = " ".join(tips)

    if not body and not heading:
        return out

    try:
        beats = await generate_spoken_beats(
            heading=heading,
            body=body,
            lesson_title=lesson or None,
        )
    except Exception:
        logger.exception("attach_spoken_beats top-level failed")
        beats = []

    if len(beats) >= 2:
        out["spokenBeats"] = beats
    return out


async def maybe_attach_spoken_beats(
    block_type: str,
    payload: Any,
    *,
    lesson_title: str = "",
) -> Any:
    """No-op for non-read blocks; attach beats for read / read_*."""
    if not is_read_block_type(block_type):
        return payload
    if not isinstance(payload, dict):
        return payload
    try:
        return await attach_spoken_beats(payload, lesson_title=lesson_title)
    except Exception:
        logger.exception("maybe_attach_spoken_beats failed for %s", block_type)
        return payload
