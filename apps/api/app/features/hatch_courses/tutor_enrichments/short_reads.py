"""
Keep generated read payloads short so course creation matches the learner UX
(one idea per screen, speakable bodies, short Say this / Not this).

Also strip generator meta notes that leak into learner-facing copy
(e.g. moment.caption = "Focus on how we transform…").
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from app.lib.human_copy import humanize_display_text, humanize_nested_strings

MAX_SECTIONS = 6
# Blog-style micro-article body (~120–220 words). Soft-cap only walls of text.
MAX_SECTION_BODY_CHARS = 1600
MAX_MOMENTS = 12
MAX_GENERIC_BLOCKS = 10
MAX_EXAMPLE_CARDS = 5
MAX_SECTION_ITEMS = 8
MAX_CAPTION_CHARS = 400
MAX_GOOD_BAD_CHARS = 800

# Meta / prompt-leak captions that must never show to learners.
_META_CAPTION_RE = re.compile(
    r"^\s*(focus on|remember to|make sure|emphasize|ensure that|"
    r"keep (?:it|this)|aim to|try to|be sure to|don't forget|"
    r"note to (?:self|writer|author)|writing tip|coach tip)\b",
    re.IGNORECASE,
)

# Rubric / essay critique — never learner-facing Hatch Coach copy.
_STIFF_WHY_RE = re.compile(
    r"\b("
    r"this response|the response|lacks specificity|fails to connect|fail to connect|"
    r"tangible benefits|does not connect|doesn't connect|lacks clarity|"
    r"insufficient|inadequate|fails to|operational benefit|relevance to"
    r")\b",
    re.IGNORECASE,
)


def _trim_text(text: str, max_chars: int = MAX_SECTION_BODY_CHARS) -> str:
    t = humanize_display_text(text) or ""
    if len(t) <= max_chars:
        return t
    cut = t.rfind(". ", 0, max_chars)
    if cut >= max_chars // 2:
        return t[: cut + 1].strip()
    cut = t.rfind(" ", 0, max_chars)
    if cut >= max_chars // 2:
        return t[:cut].strip()
    return t[:max_chars].strip()


def is_meta_caption(text: str) -> bool:
    """True for instructional / prompt-leak captions (not learner copy)."""
    t = (text or "").strip()
    if not t:
        return True
    if _META_CAPTION_RE.match(t):
        return True
    # Imperative coaching note without being dialogue (short "Focus on X." lines).
    if t.lower().startswith("focus on ") and len(t) < 160:
        return True
    return False


def is_stiff_why_caption(text: str) -> bool:
    """True for rubric/essay critique that must never reach learners."""
    t = (text or "").strip()
    if not t:
        return True
    return bool(_STIFF_WHY_RE.search(t))


def sanitize_moment_caption(kind: Any, caption: Any) -> Optional[str]:
    """
    Captions are only for quote/avoid why-notes.
    Never keep captions on teaching points, meta "Focus on…" notes, or stiff grading.
    """
    if not isinstance(caption, str):
        return None
    text = caption.strip()
    if not text:
        return None
    kind_s = str(kind or "").strip().lower()
    if kind_s == "point" or kind_s == "":
        return None
    if kind_s not in ("quote", "avoid"):
        return None
    if is_meta_caption(text) or is_stiff_why_caption(text):
        return None
    return _trim_text(text, MAX_CAPTION_CHARS)


def _sanitize_moment_row(row: Any) -> Any:
    if not isinstance(row, dict):
        return row
    out = dict(row)
    if isinstance(out.get("text"), str):
        out["text"] = _trim_text(out["text"], MAX_SECTION_BODY_CHARS)
    cleaned = sanitize_moment_caption(out.get("kind"), out.get("caption"))
    if cleaned:
        out["caption"] = cleaned
    else:
        out.pop("caption", None)
    return out


def _sanitize_moments_list(value: Any, *, cap: int = MAX_MOMENTS) -> Any:
    if not isinstance(value, list):
        return value
    return [_sanitize_moment_row(m) for m in value[:cap]]


def _shorten_section_row(row: Any) -> Any:
    if not isinstance(row, dict):
        if isinstance(row, str):
            return _trim_text(row)
        return row
    out = dict(row)
    for key in ("body", "section_body", "text", "content"):
        if isinstance(out.get(key), str):
            out[key] = _trim_text(out[key])
    # Nested moments inside a section row
    if "moments" in out:
        out["moments"] = _sanitize_moments_list(out.get("moments"), cap=MAX_MOMENTS)
    # Section-level caption is almost always generator meta — drop it.
    if "caption" in out:
        out.pop("caption", None)
    items = out.get("items")
    if isinstance(items, list) and len(items) > MAX_SECTION_ITEMS:
        out["items"] = items[:MAX_SECTION_ITEMS]
    return out


def _shorten_section_list(value: Any) -> Any:
    if not isinstance(value, list):
        return value
    trimmed = [_shorten_section_row(x) for x in value[:MAX_SECTIONS]]
    return trimmed


def shorten_read_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Soft-cap dense read payloads after LLM generation and strip meta captions.
    Does not invent new blocks — only trims / cleans within the screen.
    """
    if not isinstance(payload, dict):
        return payload

    out = dict(payload)

    for key in ("sections", "reading_sections", "lesson_content"):
        if key in out:
            out[key] = _shorten_section_list(out[key])

    if isinstance(out.get("body"), list):
        out["body"] = _shorten_section_list(out["body"])
    elif isinstance(out.get("body"), str):
        out["body"] = _trim_text(out["body"])

    if "moments" in out:
        out["moments"] = _sanitize_moments_list(out.get("moments"))

    # Nested content[] / screen.content[] shapes used by some generators
    content = out.get("content")
    if isinstance(content, list):
        out["content"] = _shorten_section_list(content)

    blocks = out.get("blocks")
    if isinstance(blocks, list):
        capped_blocks: List[Any] = []
        for b in blocks[:MAX_GENERIC_BLOCKS]:
            if isinstance(b, dict):
                bb = dict(b)
                if isinstance(bb.get("content"), str):
                    bb["content"] = _trim_text(bb["content"])
                if isinstance(bb.get("good"), str):
                    bb["good"] = _trim_text(bb["good"], MAX_GOOD_BAD_CHARS)
                if isinstance(bb.get("bad"), str):
                    bb["bad"] = _trim_text(bb["bad"], MAX_GOOD_BAD_CHARS)
                # Never keep meta captions on generic blocks
                if "caption" in bb and is_meta_caption(str(bb.get("caption") or "")):
                    bb.pop("caption", None)
                capped_blocks.append(bb)
            else:
                capped_blocks.append(b)
        out["blocks"] = capped_blocks

    cards = out.get("cards")
    if isinstance(cards, list):
        cleaned_cards: List[Any] = []
        for c in cards[:MAX_EXAMPLE_CARDS]:
            if isinstance(c, dict):
                cc = dict(c)
                if "caption" in cc and is_meta_caption(str(cc.get("caption") or "")):
                    cc.pop("caption", None)
                cleaned_cards.append(cc)
            else:
                cleaned_cards.append(c)
        out["cards"] = cleaned_cards

    # Top-level caption on a read payload is never learner copy.
    out.pop("caption", None)

    # Defense in depth: strip dash punctuation from any leftover string leaves.
    return humanize_nested_strings(out)
