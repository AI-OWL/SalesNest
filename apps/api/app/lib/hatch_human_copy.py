"""Humanize stored Hatch course / module / block copy (titles, descriptions, JSON content)."""

from __future__ import annotations

from typing import Any, Optional

from app.lib.human_copy import (
    humanize_course_label,
    humanize_generated_payload,
    humanize_multiline_text,
)
from app.models.hatch_module_content_blocks import clamp_hatch_block_title


def display_hatch_title(raw: Optional[str]) -> str:
    if not raw:
        return ""
    return humanize_course_label(raw) or str(raw).strip()


def display_hatch_description(raw: Optional[str]) -> Optional[str]:
    if raw is None:
        return None
    text = str(raw)
    if not text.strip():
        return raw
    cleaned = humanize_multiline_text(text)
    return cleaned if cleaned else raw


def display_hatch_json(value: Any) -> Any:
    if value is None:
        return None
    return humanize_generated_payload(value)


def _text_changed(before: Optional[str], after: Optional[str]) -> bool:
    return (before or "") != (after or "")


def humanize_hatch_course_row(course: Any) -> bool:
    """Mutate course title/description in place. Returns True if anything changed."""
    changed = False
    new_title = display_hatch_title(course.title or "")[:255]
    if new_title and _text_changed(course.title, new_title):
        course.title = new_title
        changed = True
    if course.description:
        new_desc = display_hatch_description(course.description)
        if new_desc is not None and _text_changed(course.description, new_desc):
            course.description = new_desc
            changed = True
    return changed


def humanize_hatch_module_row(module: Any) -> bool:
    changed = False
    new_title = display_hatch_title(module.title or "")[:255]
    if new_title and _text_changed(module.title, new_title):
        module.title = new_title
        changed = True
    if module.description:
        new_desc = display_hatch_description(module.description)
        if new_desc is not None and _text_changed(module.description, new_desc):
            module.description = new_desc
            changed = True
    for json_attr in (
        "milestone_call_config",
        "assessment_quiz_config",
        "module_metadata",
    ):
        raw = getattr(module, json_attr, None)
        if raw is None:
            continue
        cleaned = display_hatch_json(raw)
        if cleaned != raw:
            setattr(module, json_attr, cleaned)
            changed = True
    return changed


def humanize_hatch_block_row(block: Any) -> bool:
    changed = False
    if block.title:
        clamped = clamp_hatch_block_title(display_hatch_title(block.title))
        if clamped and _text_changed(block.title, clamped):
            block.title = clamped
            changed = True
    raw_content = block.content
    if raw_content is not None:
        cleaned = display_hatch_json(raw_content)
        if cleaned != raw_content:
            block.content = cleaned
            changed = True
    return changed


def humanize_hatch_course_tree(course: Any) -> dict[str, int]:
    """Mutate course, modules, and content blocks in place. Returns change counts."""
    stats = {"courses": 0, "modules": 0, "blocks": 0}
    if humanize_hatch_course_row(course):
        stats["courses"] += 1
    for module in sorted(getattr(course, "modules", None) or [], key=lambda m: m.order_index or 0):
        if humanize_hatch_module_row(module):
            stats["modules"] += 1
        for block in sorted(
            getattr(module, "content_blocks", None) or [], key=lambda b: b.order_index or 0
        ):
            if humanize_hatch_block_row(block):
                stats["blocks"] += 1
    return stats
