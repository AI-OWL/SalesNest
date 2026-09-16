"""
Flatten Hatch read-block JSONB into plain text for the lesson Tutor.

Shape families mirror frontend ``normalizeReadPayload.ts`` (sections, cards,
columns, traits, flat good/bad, canonical moments, markdown) so FE render and
BE grounding stay aligned — without inventing a second content model.
"""

from __future__ import annotations

from typing import Any

JsonRecord = dict[str, Any]


def is_read_block_type(block_type: str | None) -> bool:
    bt = (block_type or "").strip().lower()
    if not bt:
        return False
    return bt in ("read", "reading", "concept") or bt.startswith("read_")


def _as_record(value: Any) -> JsonRecord:
    return value if isinstance(value, dict) else {}


def _as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _str(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def _join_lines(parts: list[str]) -> str:
    return "\n".join(p for p in parts if p)


def _humanize(name: str) -> str:
    out = name.replace("_", " ")
    chars: list[str] = []
    for i, ch in enumerate(out):
        if ch.isupper() and i > 0 and not out[i - 1].isupper():
            chars.append(" ")
        chars.append(ch)
    s = "".join(chars).strip()
    return s[:1].upper() + s[1:] if s else s


def _is_good_label(label: str) -> bool:
    l = label.lower()
    return any(w in l for w in ("good", "strong", "effective", "prefer"))


def _is_bad_label(label: str) -> bool:
    l = label.lower()
    return any(w in l for w in ("bad", "weak", "ineffective", "avoid", "poor"))


def _promote_sections(obj: JsonRecord) -> JsonRecord:
    next_obj = dict(obj)
    if _as_list(next_obj.get("sections")):
        return next_obj
    if _as_list(next_obj.get("reading_sections")):
        next_obj["sections"] = next_obj["reading_sections"]
    elif isinstance(next_obj.get("read"), list):
        next_obj["sections"] = next_obj["read"]
    else:
        read_node = _as_record(next_obj.get("read"))
        if _as_list(read_node.get("sections")):
            next_obj["sections"] = read_node["sections"]
    if not _as_list(next_obj.get("sections")) and isinstance(next_obj.get("lesson"), list):
        next_obj["sections"] = next_obj["lesson"]
    return next_obj


def _unwrap(raw: JsonRecord) -> JsonRecord:
    """Descend into payload / screen / content / lesson wrappers (FE unwrapReadPayload)."""
    current = dict(raw)
    nested = _as_record(current.get("payload"))
    if nested:
        current = {**current, **nested}

    for _ in range(8):
        changed = False

        screen = _as_record(current.get("screen"))
        if screen:
            title = _str(screen.get("title")) or _str(current.get("title"))
            screen_content = screen.get("content")
            if isinstance(screen_content, list):
                current = {
                    **current,
                    "sections": screen_content,
                    "title": title or current.get("title"),
                }
                for key in ("good_example", "bad_example", "goodExample", "badExample"):
                    if key in screen:
                        current[key] = screen[key]
                current.pop("screen", None)
                changed = True
            else:
                sc = _promote_sections(_as_record(screen_content))
                if _as_list(sc.get("sections")) or sc:
                    current = {
                        **current,
                        **sc,
                        "title": title or _str(sc.get("title")) or current.get("title"),
                    }
                    current.pop("screen", None)
                    changed = True

        if not changed:
            lesson = _as_record(current.get("lesson"))
            if lesson:
                title = _str(lesson.get("title")) or _str(current.get("title"))
                next_obj: JsonRecord = {**current, "title": title}
                lc = lesson.get("content")
                if isinstance(lc, list):
                    next_obj["sections"] = lc
                else:
                    lc_obj = _promote_sections(_as_record(lc))
                    if _as_list(lc_obj.get("sections")):
                        next_obj.update(lc_obj)
                for key in ("good_example", "bad_example", "goodExample", "badExample"):
                    if key in lesson:
                        next_obj[key] = lesson[key]
                next_obj.pop("lesson", None)
                current = next_obj
                changed = True

        if not changed and "content" in current:
            content_val = current.get("content")
            if isinstance(content_val, list):
                current = {**current, "sections": content_val}
                current.pop("content", None)
                changed = True
            elif isinstance(content_val, dict):
                content_obj = _promote_sections(_as_record(content_val))
                title = _str(content_obj.get("title")) or _str(current.get("title"))
                if _as_list(content_obj.get("sections")):
                    current = {**current, **content_obj, "title": title}
                    current.pop("content", None)
                    changed = True
                elif content_obj:
                    # Keep nested fields (cards, columns, etc.) at top level
                    current = {**current, **content_obj, "title": title}
                    current.pop("content", None)
                    changed = True
            elif isinstance(content_val, str) and _str(content_val):
                current = {**current, "body": _str(content_val)}
                current.pop("content", None)
                changed = True

        if not changed:
            break

    if not _str(current.get("title")):
        promoted = _str(current.get("screen_title")) or _str(current.get("screenTitle"))
        if promoted:
            current["title"] = promoted

    return _promote_sections(current)


def _append_section_lines(lines: list[str], raw: JsonRecord) -> None:
    if _str(raw.get("body")) and not isinstance(raw.get("body"), list):
        lines.append(_str(raw["body"]))
        lines.append("")

    for item in _as_list(raw.get("learningContentItems")):
        if isinstance(item, str) and item.strip():
            lines.append(item.strip())
            continue
        row = _as_record(item)
        heading = _str(row.get("heading"))
        body = _str(row.get("body")) or _str(row.get("content"))
        if heading:
            lines.append(f"## {heading}")
        if body:
            lines.append(body)
        lines.append("")

    section_list = _as_list(raw.get("sections")) or _as_list(raw.get("reading_sections"))
    for sec in section_list:
        if isinstance(sec, str) and sec.strip():
            lines.append(sec.strip())
            lines.append("")
            continue
        row = _as_record(sec)
        heading = (
            _str(row.get("heading")) or _str(row.get("section_heading")) or _str(row.get("title"))
        )
        body = (
            _str(row.get("body"))
            or _str(row.get("section_body"))
            or _str(row.get("content"))
            or _str(row.get("text"))
        )
        items = [_str(x) for x in _as_list(row.get("items")) if _str(x)]
        if heading:
            lines.append(f"## {heading}")
        if body:
            lines.append(body)
        for it in items:
            lines.append(f"- {it}")
        if heading or body or items:
            lines.append("")


def _append_cards(lines: list[str], cards: list[Any]) -> None:
    for item in cards:
        if isinstance(item, str) and item.strip():
            lines.append(item.strip())
            lines.append("")
            continue
        card = _as_record(item)

        situation = _str(card.get("situation"))
        good_resp = _str(card.get("good_response")) or _str(card.get("goodResponse"))
        bad_resp = _str(card.get("bad_response")) or _str(card.get("badResponse"))
        pq = _str(card.get("prospectQuestion"))
        if situation or pq or good_resp or bad_resp:
            topic = _str(card.get("topic"))
            if topic:
                lines.append(f"## {topic}")
            if situation:
                lines.append(f"Situation: {situation}")
            if pq:
                lines.append(f"Prospect asks: {pq}")
            if good_resp:
                lines.append(f"Say this: {good_resp}")
            if bad_resp:
                lines.append(f"Not this: {bad_resp}")
            lines.append("")
            continue

        label = _str(card.get("label")) or _str(card.get("header")) or _str(card.get("heading"))
        content = card.get("content")
        text = ""
        if isinstance(content, str):
            text = _str(content)
        else:
            co = _as_record(content)
            text = _str(co.get("script")) or _str(co.get("body")) or _str(co.get("content"))
        text = text or _str(card.get("body")) or _str(card.get("quote"))
        if not text:
            continue
        if label and _is_good_label(label):
            lines.append(f"Say this: {text}")
        elif label and _is_bad_label(label):
            lines.append(f"Not this: {text}")
        elif label:
            lines.append(f"## {label}")
            lines.append(text)
        else:
            lines.append(text)
        lines.append("")


def _append_columns(lines: list[str], columns: list[Any]) -> None:
    for col in columns:
        row = _as_record(col)
        role = _str(row.get("role"))
        responsibilities = _str(row.get("responsibilities"))
        if role and responsibilities:
            lines.append(f"## {role}")
            lines.append(responsibilities)
            cx = _str(row.get("customer_experience"))
            if cx:
                lines.append(cx)
            lines.append("")
            continue
        heading = _str(row.get("heading"))
        body = _str(row.get("body"))
        if heading:
            lines.append(f"## {heading}")
        if body:
            lines.append(body)
        for key, default_label in (
            ("introduceItems", "Introduce"),
            ("explainItems", "Explain"),
            ("focusItems", "Focus"),
        ):
            items = [_str(x) for x in _as_list(row.get(key)) if _str(x)]
            if items:
                lines.append(default_label + ":")
                for item in items:
                    lines.append(f"- {item}")
        if heading or body:
            lines.append("")


def _append_traits(lines: list[str], raw: JsonRecord) -> None:
    for key in ("traits", "oftenPrioritizes", "whatThisSoundsLike", "communicationTips"):
        items = [_str(x) for x in _as_list(raw.get(key)) if _str(x)]
        if not items:
            continue
        lines.append(f"## {_humanize(key)}")
        if key == "whatThisSoundsLike":
            lines.extend(items)
        else:
            lines.extend(f"- {item}" for item in items)
        lines.append("")


def _append_example_fields(lines: list[str], raw: JsonRecord) -> None:
    specs = (
        (("good_example", "goodExample", "good_examples", "goodExamples"), "Say this"),
        (("bad_example", "badExample", "bad_examples", "badExamples"), "Not this"),
    )
    for keys, label in specs:
        for key in keys:
            if key not in raw:
                continue
            value = raw[key]
            texts: list[str] = []
            if isinstance(value, str) and _str(value):
                texts.append(_str(value))
            elif isinstance(value, list):
                for item in value:
                    if isinstance(item, str) and item.strip():
                        texts.append(item.strip())
                    else:
                        row = _as_record(item)
                        t = (
                            _str(row.get("dialogue"))
                            or _str(row.get("body"))
                            or _str(row.get("text"))
                            or _str(row.get("content"))
                        )
                        if t:
                            texts.append(t)
            else:
                row = _as_record(value)
                t = (
                    _str(row.get("dialogue"))
                    or _str(row.get("body"))
                    or _str(row.get("text"))
                    or _str(row.get("content"))
                )
                if t:
                    texts.append(t)
            for t in texts:
                lines.append(f"{label}: {t}")
            if texts:
                lines.append("")
            break


def _append_moments(lines: list[str], moments: list[Any]) -> None:
    for m in moments:
        row = _as_record(m)
        kind = _str(row.get("kind")) or "point"
        label = _str(row.get("label"))
        text = _str(row.get("text"))
        caption = _str(row.get("caption"))
        if not text:
            continue
        if kind == "quote":
            prefix = label or "Say this"
            lines.append(f"{prefix}: {text}")
        elif kind == "avoid":
            prefix = label or "Not this"
            lines.append(f"{prefix}: {text}")
        else:
            if label:
                lines.append(f"## {label}")
            lines.append(text)
        if caption:
            lines.append(f"({caption})")
        lines.append("")


def _append_markdown(lines: list[str], md: str) -> None:
    if md:
        lines.append(md.strip())
        lines.append("")


def _append_blocks(lines: list[str], blocks: list[Any]) -> None:
    for block in blocks:
        row = _as_record(block)
        typ = _str(row.get("type"))
        if typ == "paragraph":
            c = _str(row.get("content"))
            if c:
                lines.append(c)
                lines.append("")
        elif typ == "steps":
            for i, step in enumerate(_as_list(row.get("steps"))):
                s = _str(step)
                if s:
                    lines.append(f"{i + 1}. {s}")
            lines.append("")
        elif typ == "example_pair":
            good = _str(row.get("good"))
            bad = _str(row.get("bad"))
            if good:
                lines.append(f"Say this: {good}")
            if bad:
                lines.append(f"Not this: {bad}")
            lines.append("")
        elif typ == "rule":
            c = _str(row.get("content"))
            if c:
                label = _str(row.get("ruleLabel")) or "Bottom line"
                lines.append(f"## {label}")
                lines.append(c)
                lines.append("")


def flatten_read_block_content(
    *,
    block_type: str,
    block_title: str | None,
    content: Any,
) -> tuple[str, str]:
    """
    Returns (resolved_title, plain_text_body) for tutor grounding.
    """
    raw = _unwrap(_as_record(content))
    title = (
        _str(block_title)
        or _str(raw.get("title"))
        or _str(raw.get("screen_title"))
        or _str(raw.get("screenTitle"))
        or "Read"
    )

    lines: list[str] = []

    moments = _as_list(raw.get("moments"))
    if moments:
        _append_moments(lines, moments)
    elif _str(raw.get("markdown")):
        _append_markdown(lines, _str(raw["markdown"]))
    elif _as_list(raw.get("blocks")):
        _append_blocks(lines, _as_list(raw["blocks"]))
    elif _as_list(raw.get("columns")):
        _append_columns(lines, _as_list(raw["columns"]))
    elif _as_list(raw.get("cards")):
        _append_cards(lines, _as_list(raw["cards"]))
    else:
        _append_section_lines(lines, raw)
        _append_example_fields(lines, raw)
        if (
            block_type.startswith("read_icp_personality_")
            or raw.get("traits")
            or raw.get("whatThisSoundsLike")
        ):
            _append_traits(lines, raw)
        if _as_list(raw.get("cards")):
            _append_cards(lines, _as_list(raw["cards"]))
        if _as_list(raw.get("columns")):
            _append_columns(lines, _as_list(raw["columns"]))

    # Always pick up top-level good/bad if not already covered
    if not any(l.startswith("Say this:") or l.startswith("Not this:") for l in lines):
        _append_example_fields(lines, raw)

    takeaway = _str(raw.get("takeaway"))
    if takeaway:
        lines.append("## Takeaway")
        lines.append(takeaway)
        lines.append("")

    body = _join_lines(lines).strip()
    if not body:
        # Last resort: compact JSON-ish dump of string leaves
        leftovers: list[str] = []
        for k, v in raw.items():
            if k in ("quiz", "screen_id", "payload"):
                continue
            if isinstance(v, str) and v.strip():
                leftovers.append(f"{_humanize(k)}: {v.strip()}")
        body = _join_lines(leftovers).strip() or "(This lesson block has no readable text yet.)"

    return title, body
