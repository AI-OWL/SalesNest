"""Helpers to decide whether a Hatch module has fully generated content."""

from __future__ import annotations

from typing import Any, List, Optional, Sequence

from sqlalchemy.orm import Session

from app.models.hatch_module_content_blocks import HatchModuleContentBlock

# Generation fallbacks / FE pending copy — must NOT count as real lessons.
def expected_block_count(block_flow: Optional[Sequence[str]]) -> int:
    if not block_flow:
        return 0
    return len([b for b in block_flow if b])


def text_is_placeholder(text: str) -> bool:
    """True for stub copy written when LLM generation failed or content is pending."""
    low = (text or "").strip().lower()
    if not low:
        return True
    if "is being prepared" in low:
        return True
    if "content for this lesson" in low and "prepared" in low:
        return True
    return False


_BODY_KEYS = (
    "moments",
    "sections",
    "reading_sections",
    "lesson_content",
    "body",
    "text",
    "cards",
    "items",
    "question",
    "options",
    "prompt",
    "sentence",
    "instruction",
    "instructions",
    "scenarios",
    "lines",
    "fields",
    "stem",
    "goodExample",
    "good_example",
    "badExample",
    "bad_example",
)


def block_content_is_populated(content: Any) -> bool:
    """True when a content block payload has real lesson material (not empty/placeholder)."""
    if content is None:
        return False
    if isinstance(content, str):
        return bool(content.strip()) and not text_is_placeholder(content)
    if isinstance(content, list):
        return any(block_content_is_populated(item) for item in content)
    if not isinstance(content, dict):
        return True

    meaningful = {
        k: v for k, v in content.items() if not str(k).startswith("__")
    }
    if not meaningful:
        return False

    # Prefer body fields — a title alone must not mask placeholder moments.
    body_present = [k for k in _BODY_KEYS if k in meaningful]
    if body_present:
        return any(block_content_is_populated(meaningful[k]) for k in body_present)

    for value in meaningful.values():
        if isinstance(value, str):
            if value.strip() and not text_is_placeholder(value):
                return True
            continue
        if isinstance(value, (list, dict)) and block_content_is_populated(value):
            return True
        if value not in (None, "", [], {}) and not isinstance(value, (str, list, dict)):
            return True
    return False


def module_blocks_have_complete_content(
    blocks: Sequence[Any],
    block_flow: Optional[Sequence[str]],
) -> bool:
    """In-memory completeness check (no DB) — used by serialize + tests."""
    expected = expected_block_count(block_flow)
    if expected == 0:
        return False
    rows = list(blocks or [])
    if len(rows) < expected:
        return False
    if not all(block_content_is_populated(getattr(b, "content", None)) for b in rows):
        return False

    by_order = {
        int(getattr(b, "order_index", -1)): b
        for b in rows
        if getattr(b, "order_index", None) is not None
    }
    planned = [b for b in (block_flow or []) if b]
    if len(by_order) >= expected:
        for idx, _bt in enumerate(planned):
            block = by_order.get(idx)
            if block is None or not block_content_is_populated(getattr(block, "content", None)):
                return False
        return True

    populated = sum(
        1 for b in rows if block_content_is_populated(getattr(b, "content", None))
    )
    return populated >= expected


def module_has_complete_content(
    db: Session,
    module: Any,
    *,
    min_ratio: float = 1.0,
) -> bool:
    """
    True only when every planned lesson in block_flow exists AND has real content.

    Purely a content-completeness check — does NOT read module.status, since
    callers (e.g. ContentGenerator.generate_content) use this result to DECIDE
    module.status.

    ``min_ratio`` is retained for call-site compatibility but ignored: modules
    must be 100% complete (all lessons present with populated content).
    """
    del min_ratio  # full coverage required
    flow = list(getattr(module, "block_flow", None) or [])
    blocks: List[Any] = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == module.id)
        .all()
    )
    return module_blocks_have_complete_content(blocks, flow)
