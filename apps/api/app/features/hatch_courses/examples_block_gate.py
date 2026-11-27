"""Validate / locate the canonical examples block (good vs bad call snippets)."""

from __future__ import annotations

from typing import Any, List, Optional, Sequence, Tuple

from app.features.hatch_courses.course_pedagogy import (
    find_examples_block_index,
    is_examples_block_type,
    is_lesson_read_block,
)


def _str(v: Any) -> str:
    return str(v or "").strip()


def _why_items(card: dict, good: bool) -> List[str]:
    key = "goodWhyItems" if good else "badWhyItems"
    raw = card.get(key) or card.get("good_why_items" if good else "bad_why_items")
    if isinstance(raw, list):
        return [x for x in (_str(i) for i in raw) if x]
    if isinstance(raw, str) and raw.strip():
        return [raw.strip()]
    return []


def examples_payload_is_real(block_type: str, content: Any) -> bool:
    """
    True when the examples block has at least one good/bad pair with explanatory why.

    Accepts read_*_examples cards or generic ``read`` with ``example_pair`` blocks.
    """
    if not isinstance(content, dict):
        return False
    bt = _str(block_type).lower()

    if is_examples_block_type(bt):
        cards = content.get("cards")
        if not isinstance(cards, list) or not cards:
            return False
        for card in cards:
            if not isinstance(card, dict):
                continue
            good = _str(
                card.get("goodResponse")
                or card.get("good_response")
                or card.get("goodExample")
                or card.get("good_example")
            )
            bad = _str(
                card.get("badResponse")
                or card.get("bad_response")
                or card.get("badExample")
                or card.get("bad_example")
            )
            if not good or not bad:
                continue
            why_g = _why_items(card, True)
            why_b = _why_items(card, False)
            if why_g or why_b:
                return True
        return False

    if bt == "read":
        blocks = content.get("blocks")
        if not isinstance(blocks, list):
            return False
        for blk in blocks:
            if not isinstance(blk, dict):
                continue
            if _str(blk.get("type")).lower() != "example_pair":
                continue
            good = _str(blk.get("good"))
            bad = _str(blk.get("bad"))
            if good and bad:
                return True
    return False


def examples_gate_error_message(module_title: str) -> str:
    return (
        f"Module {module_title!r}: examples block missing strong/weak call pairs with "
        "why-annotations (cards or example_pair). Regenerate or edit examples content."
    )


def canonical_module_examples_satisfied(
    blocks_sorted: Sequence[Any],
    block_flow: Sequence[str],
) -> Tuple[bool, Optional[str]]:
    """
    Return (ok, error_message) for the canonical examples gate.
    """
    idx = find_examples_block_index(list(block_flow))
    if idx is None:
        return True, None
    if idx >= len(blocks_sorted):
        return False, "Examples block row missing from generated content."
    block = blocks_sorted[idx]
    bt = _str(getattr(block, "block_type", None))
    content = getattr(block, "content", None)
    if examples_payload_is_real(bt, content):
        return True, None
    return False, "Examples block content is empty or missing good/bad pairs with why text."


def should_enforce_examples_gate(module_metadata: Any) -> bool:
    """New custom/library pedagogy modules — not fixed new-hire templates."""
    if not isinstance(module_metadata, dict):
        return True
    if module_metadata.get("library_audience") == "new_hire":
        return False
    if module_metadata.get("new_hire_module_order") is not None:
        return False
    return True