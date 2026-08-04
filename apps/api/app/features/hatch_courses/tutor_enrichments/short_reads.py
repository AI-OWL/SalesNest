"""
Keep generated read payloads short so course creation matches the learner UX
(one idea per screen, speakable bodies, short Say this / Not this).
"""

from __future__ import annotations

from typing import Any, Dict, List


MAX_SECTIONS = 2
MAX_SECTION_BODY_CHARS = 420
MAX_MOMENTS = 4
MAX_GENERIC_BLOCKS = 3
MAX_EXAMPLE_CARDS = 2


def _trim_text(text: str, max_chars: int = MAX_SECTION_BODY_CHARS) -> str:
    t = (text or "").strip()
    if len(t) <= max_chars:
        return t
    cut = t.rfind(". ", 0, max_chars)
    if cut >= max_chars // 2:
        return t[: cut + 1].strip()
    cut = t.rfind(" ", 0, max_chars)
    if cut >= max_chars // 2:
        return t[:cut].strip()
    return t[:max_chars].strip()


def _shorten_section_row(row: Any) -> Any:
    if not isinstance(row, dict):
        if isinstance(row, str):
            return _trim_text(row)
        return row
    out = dict(row)
    for key in ("body", "section_body", "text", "content"):
        if isinstance(out.get(key), str):
            out[key] = _trim_text(out[key])
    items = out.get("items")
    if isinstance(items, list) and len(items) > 4:
        out["items"] = items[:4]
    return out


def _shorten_section_list(value: Any) -> Any:
    if not isinstance(value, list):
        return value
    trimmed = [_shorten_section_row(x) for x in value[:MAX_SECTIONS]]
    return trimmed


def shorten_read_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Soft-cap dense read payloads after LLM generation.
    Does not invent new blocks — only trims length within the screen.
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

    moments = out.get("moments")
    if isinstance(moments, list):
        capped: List[Any] = []
        for m in moments[:MAX_MOMENTS]:
            if isinstance(m, dict):
                mm = dict(m)
                if isinstance(mm.get("text"), str):
                    mm["text"] = _trim_text(mm["text"], 280)
                capped.append(mm)
            else:
                capped.append(m)
        out["moments"] = capped

    blocks = out.get("blocks")
    if isinstance(blocks, list):
        capped_blocks: List[Any] = []
        for b in blocks[:MAX_GENERIC_BLOCKS]:
            if isinstance(b, dict):
                bb = dict(b)
                if isinstance(bb.get("content"), str):
                    bb["content"] = _trim_text(bb["content"])
                if isinstance(bb.get("good"), str):
                    bb["good"] = _trim_text(bb["good"], 280)
                if isinstance(bb.get("bad"), str):
                    bb["bad"] = _trim_text(bb["bad"], 280)
                capped_blocks.append(bb)
            else:
                capped_blocks.append(b)
        out["blocks"] = capped_blocks

    cards = out.get("cards")
    if isinstance(cards, list) and len(cards) > MAX_EXAMPLE_CARDS:
        out["cards"] = cards[:MAX_EXAMPLE_CARDS]

    return out
