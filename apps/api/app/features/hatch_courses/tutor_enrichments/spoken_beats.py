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
2. closing — one short forward-pointing transition (e.g. "Hold onto that — we'll build on it next.")
   Never invent a quiz, practice check, "Continue for…", "Try this", or apply-this task.
   Checkpoints are separate screens — do not tease them.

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
    # Drop markdown heading markers so "## Title. Body" still splits cleanly.
    text = re.sub(r"^#{1,6}\s+", "", text)
    text = re.sub(r"\s+#{1,6}\s+", ". ", text)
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


def _fallback_closing(*, tease_checkpoint: bool = False) -> str:
    del tease_checkpoint  # Checkpoints are separate screens — never tease them in copy.
    return "Hold onto that — we'll build on it next."


async def generate_spoken_beats(
    *,
    heading: str,
    body: str,
    items: Optional[List[str]] = None,
    lesson_title: Optional[str] = None,
    tease_checkpoint: bool = False,
) -> List[str]:
    """Build beats: [opening] + verbatim body sentences + [closing]."""
    del tease_checkpoint  # Kept for call-site compat; never tease practice checks in narration.
    heading = (heading or "").strip()
    body = (body or "").strip()
    item_lines = [str(i).strip() for i in (items or []) if str(i).strip()]

    if not body and item_lines:
        # Items-only sections (common in Company DNA) — each bullet is a middle beat.
        body = " ".join(
            line if line.endswith((".", "!", "?")) else f"{line}." for line in item_lines
        )

    if not body and not heading:
        return []

    middle = split_body_into_sentences(body)
    if not middle and body:
        middle = [body]
    # Prefer discrete item lines when they carry more of the on-screen content.
    if item_lines and len(item_lines) > len(middle):
        middle = [
            line if line.endswith((".", "!", "?")) else f"{line}." for line in item_lines
        ]

    items_block = ""
    if item_lines:
        items_block = "Bullets on screen:\n" + "\n".join(f"- {i}" for i in item_lines)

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
        "Closing preference: end with a short forward-pointing transition. "
        "Do NOT invent a quiz, practice check, 'Continue for…', 'Try this', or apply-this task."
    )
    user_parts.append('Return JSON: { "opening": "...", "closing": "..." }')

    opening = _fallback_opening(heading)
    closing = _fallback_closing()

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
        if isinstance(m, str) and m.strip():
            parts.append(m.strip())
            continue
        if not isinstance(m, dict):
            continue
        kind = str(m.get("kind") or "").strip().lower()
        for key in ("label", "text", "body", "content"):
            val = m.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
        # Captions: only quote/avoid why-notes; never teaching-point / meta "Focus on…"
        caption = m.get("caption")
        if isinstance(caption, str) and caption.strip():
            from .short_reads import is_meta_caption

            if kind in ("quote", "avoid") and not is_meta_caption(caption):
                parts.append(caption.strip())
    return " ".join(parts)


def _paragraph_blocks_body(blocks: Any) -> str:
    """Flatten read.blocks (paragraph / steps / rule / example_pair) into speakable text."""
    if not isinstance(blocks, list):
        return ""
    parts: List[str] = []
    for b in blocks:
        if isinstance(b, str) and b.strip():
            parts.append(b.strip())
            continue
        if not isinstance(b, dict):
            continue
        for key in ("content", "body", "text", "ruleLabel", "label", "heading", "title"):
            val = b.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
        steps = b.get("steps")
        if isinstance(steps, list):
            for step in steps:
                line = ""
                if isinstance(step, str) and step.strip():
                    line = step.strip()
                elif isinstance(step, dict):
                    for sk in ("text", "content", "body", "label"):
                        sv = step.get(sk)
                        if isinstance(sv, str) and sv.strip():
                            line = sv.strip()
                            break
                if line:
                    parts.append(line if line.endswith((".", "!", "?")) else f"{line}.")
        for key in ("good", "bad", "goodExample", "badExample"):
            val = b.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
        items = b.get("items")
        if isinstance(items, list):
            for item in items:
                if isinstance(item, str) and item.strip():
                    line = item.strip()
                    parts.append(line if line.endswith((".", "!", "?")) else f"{line}.")
    return " ".join(parts)


def _columns_body(columns: Any) -> tuple[str, str, List[str]]:
    """Company DNA who-we-are columns → heading, body, items."""
    if not isinstance(columns, list) or not columns:
        return "", "", []
    headings: List[str] = []
    bodies: List[str] = []
    items: List[str] = []
    for col in columns:
        if not isinstance(col, dict):
            continue
        h = col.get("heading")
        if isinstance(h, str) and h.strip():
            headings.append(h.strip())
        for key in ("body", "text", "content"):
            val = col.get(key)
            if isinstance(val, str) and val.strip():
                bodies.append(val.strip())
        for key in (
            "introduceItems",
            "explainItems",
            "focusItems",
            "items",
        ):
            raw = col.get(key)
            if isinstance(raw, list):
                items.extend(str(i).strip() for i in raw if str(i).strip())
        for key in ("introduceLabel", "explainLabel", "focusLabel"):
            val = col.get(key)
            if isinstance(val, str) and val.strip():
                bodies.append(val.strip())
    heading = headings[0] if len(headings) == 1 else " · ".join(headings[:3])
    return heading, " ".join(bodies), items


def _learning_items_body(items: Any) -> str:
    if not isinstance(items, list):
        return ""
    parts: List[str] = []
    for item in items:
        if isinstance(item, str) and item.strip():
            parts.append(item.strip())
            continue
        if not isinstance(item, dict):
            continue
        for key in ("text", "body", "content", "title", "heading", "label"):
            val = item.get(key)
            if isinstance(val, str) and val.strip():
                parts.append(val.strip())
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
    elif isinstance(section.get("content"), str) and section["content"].strip():
        body = section["content"].strip()
    else:
        body = _moments_body(section.get("moments"))
    if not body:
        body = _paragraph_blocks_body(section.get("blocks"))

    items: List[str] = []
    raw_items = section.get("items")
    if isinstance(raw_items, list):
        items = [str(i).strip() for i in raw_items if str(i).strip()]

    return heading, body, items


def _payload_narratable_source(payload: Dict[str, Any]) -> tuple[str, str, List[str]]:
    """Best-effort heading/body/items from any read payload shape."""
    title_hint = ""
    if isinstance(payload.get("title"), str):
        title_hint = payload["title"].strip()

    heading, body, items = _columns_body(payload.get("columns"))
    if body or items:
        return heading or title_hint, body, items

    body = _moments_body(payload.get("moments"))
    if not body:
        body = _paragraph_blocks_body(payload.get("blocks"))
    if not body and isinstance(payload.get("body"), str):
        body = payload["body"].strip()
    if not body:
        body = _learning_items_body(payload.get("learningContentItems"))
    if not body and isinstance(payload.get("tips"), list):
        tips = [str(t).strip() for t in payload["tips"] if str(t).strip()]
        body = " ".join(tips)
    for key in ("goodExample", "goodWhy", "badExample"):
        val = payload.get(key)
        if isinstance(val, str) and val.strip():
            body = f"{body} {val.strip()}".strip()
    bad_why = payload.get("badWhyItems")
    if isinstance(bad_why, list):
        body = f"{body} {' '.join(str(i).strip() for i in bad_why if str(i).strip())}".strip()

    return title_hint, body, items


def _payload_already_has_beats(payload: Dict[str, Any]) -> bool:
    """True only when beats already include real middle content (not bookends alone)."""
    top = payload.get("spokenBeats")
    if isinstance(top, list):
        cleaned = [b.strip() for b in top if isinstance(b, str) and b.strip()]
        if len(cleaned) >= 3:
            return True
    for key in ("sections", "reading_sections", "lesson_content"):
        sections = payload.get(key)
        if not isinstance(sections, list):
            continue
        for sec in sections:
            if not isinstance(sec, dict):
                continue
            beats = sec.get("spokenBeats")
            if isinstance(beats, list):
                cleaned = [b.strip() for b in beats if isinstance(b, str) and b.strip()]
                if len(cleaned) >= 3:
                    return True
    return False


async def attach_spoken_beats(
    payload: Dict[str, Any],
    *,
    lesson_title: str = "",
    tease_checkpoint: bool = False,
) -> Dict[str, Any]:
    """
    Attach spokenBeats to a read-block payload (mutates a shallow copy).

    - Sectioned lessons: each section gets spokenBeats; top-level spokenBeats
      mirrors the first section (convenience for single-page readers).
    - Moments / blocks-only: top-level spokenBeats from combined body.
    - tease_checkpoint: ignored (kept for call-site compat). Never tease practice checks.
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
        dict_indices = [i for i, sec in enumerate(sections) if isinstance(sec, dict)]
        last_dict_i = dict_indices[-1] if dict_indices else -1
        for si, sec in enumerate(sections):
            if not isinstance(sec, dict):
                new_sections.append(sec)
                continue
            sec_out = dict(sec)
            existing = sec_out.get("spokenBeats")
            if isinstance(existing, list):
                cleaned_existing = [
                    str(b).strip() for b in existing if str(b).strip()
                ]
                # Keep only if it already has middle content; rewrite bookend-only stubs.
                if len(cleaned_existing) >= 3:
                    new_sections.append(sec_out)
                    if first_beats is None:
                        first_beats = cleaned_existing
                    continue

            heading, body, items = _extract_section_source(sec_out)
            if not body and not items and not heading:
                new_sections.append(sec_out)
                continue

            try:
                beats = await generate_spoken_beats(
                    heading=heading,
                    body=body,
                    items=items or None,
                    lesson_title=lesson or None,
                    tease_checkpoint=bool(tease_checkpoint and si == last_dict_i),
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
        if first_beats and len(first_beats) >= 2:
            out["spokenBeats"] = first_beats
        # If sections existed but produced no narratable body, fall through to
        # top-level blocks/columns rather than returning bookends-only.
        if first_beats and len(first_beats) >= 3:
            return out
        if first_beats is None:
            # Empty section shells — try top-level shapes below.
            break
        # Bookends-only from heading-only sections: still try top-level enrichment.
        break

    heading, body, items = _payload_narratable_source(out)
    if not body and not items and not heading:
        return out

    try:
        beats = await generate_spoken_beats(
            heading=heading,
            body=body,
            items=items or None,
            lesson_title=lesson or None,
            tease_checkpoint=tease_checkpoint,
        )
    except Exception:
        logger.exception("attach_spoken_beats top-level failed")
        beats = []

    if len(beats) >= 2:
        out["spokenBeats"] = beats
        # Also stamp onto first section when present so per-section readers pick it up.
        for key in section_keys:
            sections = out.get(key)
            if not isinstance(sections, list) or not sections:
                continue
            patched: List[Any] = []
            for i, sec in enumerate(sections):
                if not isinstance(sec, dict):
                    patched.append(sec)
                    continue
                sec_out = dict(sec)
                existing = sec_out.get("spokenBeats")
                existing_len = (
                    len([b for b in existing if isinstance(b, str) and b.strip()])
                    if isinstance(existing, list)
                    else 0
                )
                if i == 0 or existing_len < 3:
                    sec_out["spokenBeats"] = beats
                patched.append(sec_out)
            out[key] = patched
            break
    return out


async def maybe_attach_spoken_beats(
    block_type: str,
    payload: Any,
    *,
    lesson_title: str = "",
    tease_checkpoint: bool = False,
) -> Any:
    """No-op for non-read blocks; attach beats for read / read_*."""
    if not is_read_block_type(block_type):
        return payload
    if not isinstance(payload, dict):
        return payload
    try:
        from .short_reads import shorten_read_payload

        payload = shorten_read_payload(payload)
        return await attach_spoken_beats(
            payload,
            lesson_title=lesson_title,
            tease_checkpoint=tease_checkpoint,
        )
    except Exception:
        logger.exception("maybe_attach_spoken_beats failed for %s", block_type)
        return payload
