"""Validate knowledge_check and nested postReadCheck packs (no catalog fallbacks)."""

from __future__ import annotations

import re
from typing import Any, List, Sequence, Tuple

from app.features.hatch_courses.course_pedagogy import (
    is_knowledge_check_block,
    is_lesson_read_block,
)
from app.features.hatch_courses.lesson_sequence import (
    is_lesson_sequence_block,
    validate_lesson_sequence_payload,
)

CONTENT_FALLBACK_FLAG = "__contentFallback"
_PLACEHOLDER_ID_RE = re.compile(r"^(kc-)?placeholder-\d+$", re.IGNORECASE)
_PLACEHOLDER_TAUGHT_PREFIX = re.compile(r"^placeholder\s*[—–\-]", re.IGNORECASE)


def _str(value: Any) -> str:
    return str(value or "").strip()


def checkpoint_item_uses_fallback(item: Any) -> bool:
    row = item if isinstance(item, dict) else {}
    item_id = _str(row.get("id"))
    if item_id and _PLACEHOLDER_ID_RE.match(item_id):
        return True
    taught = _str(row.get("taughtPoint") or row.get("taught_point"))
    if taught and _PLACEHOLDER_TAUGHT_PREFIX.match(taught):
        return True
    return False


def checkpoint_session_uses_fallback(content: Any) -> bool:
    if not isinstance(content, dict):
        return False
    if content.get(CONTENT_FALLBACK_FLAG) is True:
        return True
    items = content.get("items")
    if not isinstance(items, list) or not items:
        return False
    return all(checkpoint_item_uses_fallback(it) for it in items)


def knowledge_check_content_is_real(content: Any) -> Tuple[bool, str]:
    if not isinstance(content, dict):
        return False, "knowledge_check content missing"
    if checkpoint_session_uses_fallback(content):
        return False, "knowledge_check uses catalog fallback"
    items = content.get("items")
    if not isinstance(items, list) or len(items) < 3:
        return False, "knowledge_check items missing or too few"
    return True, ""


def post_read_check_pack_is_real(pack: Any) -> Tuple[bool, str]:
    if not isinstance(pack, dict):
        return False, "postReadCheck missing"
    if checkpoint_session_uses_fallback(pack):
        return False, "postReadCheck uses catalog fallback"
    items = pack.get("items")
    if not isinstance(items, list) or len(items) < 1:
        return False, "postReadCheck items missing"
    return True, ""


def read_block_post_read_check_is_real(block_content: Any) -> Tuple[bool, str]:
    if not isinstance(block_content, dict):
        return False, "read content missing"
    if "postReadCheck" not in block_content:
        return False, "postReadCheck not attached"
    return post_read_check_pack_is_real(block_content.get("postReadCheck"))


def module_checkpoint_content_satisfied(
    sorted_rows: Sequence[Any],
    planned: Sequence[str],
) -> Tuple[bool, str]:
    """Every knowledge_check slot and lesson read has grounded checks; every lesson_sequence
    has all six steps with valid practice fields."""
    if len(sorted_rows) < len(planned):
        return False, "missing content blocks for planned flow"

    for i, bt in enumerate(planned):
        block = sorted_rows[i]
        content = getattr(block, "content", None)
        block_type = _str(bt) or _str(getattr(block, "block_type", ""))

        if is_knowledge_check_block(block_type):
            ok, err = knowledge_check_content_is_real(content)
            if not ok:
                return False, f"slot {i} ({block_type}): {err}"

        if is_lesson_read_block(block_type):
            ok, err = read_block_post_read_check_is_real(content)
            if not ok:
                return False, f"slot {i} ({block_type}): {err}"

        if is_lesson_sequence_block(block_type):
            ok, err = validate_lesson_sequence_payload(content)
            if not ok:
                return False, f"slot {i} ({block_type}): {err}"

    return True, ""
