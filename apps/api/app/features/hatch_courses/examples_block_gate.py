"""Validate / locate the canonical examples block (good vs bad call snippets)."""

from __future__ import annotations

import logging
from typing import Any, List, Optional, Sequence, Tuple

logger = logging.getLogger(__name__)

from app.features.hatch_courses.course_pedagogy import (
    find_examples_block_index,
    is_examples_block_type,
    is_lesson_read_block,
)


def examples_blocks_in_flow(block_flow: Sequence[str]) -> List[Tuple[int, str]]:
    """All typed examples slots in a module flow (new-hire may have more than one)."""
    out: List[Tuple[int, str]] = []
    for i, bt in enumerate(block_flow):
        if is_examples_block_type(str(bt)):
            out.append((i, str(bt)))
    return out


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


def new_hire_module_order_from_metadata(module_metadata: Any) -> Optional[int]:
    if not isinstance(module_metadata, dict):
        return None
    raw = module_metadata.get("new_hire_module_order")
    if raw is None:
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def should_audit_new_hire_typed_examples(module_metadata: Any) -> bool:
    """Run good/bad+why checks on each read_*_examples block during new-hire generation."""
    if not isinstance(module_metadata, dict):
        return False
    if module_metadata.get("library_audience") == "new_hire":
        return True
    return new_hire_module_order_from_metadata(module_metadata) is not None


def should_block_new_hire_typed_examples(module_metadata: Any) -> bool:
    """
    Only canonical-tail pilot modules block generation when examples fail.
    Follows NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS so rollout is per-module.
    """
    if not should_audit_new_hire_typed_examples(module_metadata):
        return False
    from app.features.hatch_courses.new_hire_course import NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS

    order = new_hire_module_order_from_metadata(module_metadata)
    return order is not None and order in NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS


def record_new_hire_examples_gate_issue(
    module_metadata: Any,
    message: str,
    *,
    plan_id: Any,
    failures: List[str],
    fail_plan_ids: set,
) -> None:
    """Pilot modules fail the write path; other new-hire modules log and continue."""
    if should_block_new_hire_typed_examples(module_metadata):
        failures.append(message)
        fail_plan_ids.add(plan_id)
        return
    logger.warning(
        "new_hire_examples_audit (non-blocking) order=%s: %s",
        new_hire_module_order_from_metadata(module_metadata),
        message,
    )


def should_enforce_new_hire_typed_examples(module_metadata: Any) -> bool:
    """Deprecated alias — use should_block_new_hire_typed_examples."""
    return should_block_new_hire_typed_examples(module_metadata)


def should_enforce_examples_gate(module_metadata: Any) -> bool:
    """Custom/library Driver's Ed modules — not new-hire typed templates."""
    if not isinstance(module_metadata, dict):
        return True
    if should_audit_new_hire_typed_examples(module_metadata):
        return False
    return True
