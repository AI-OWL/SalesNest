"""Helpers to decide whether a Hatch module has fully generated content."""

from __future__ import annotations

from typing import Any, Optional, Sequence

from sqlalchemy.orm import Session

from app.models.hatch_module_content_blocks import HatchModuleContentBlock

# Pipeline slots filled asynchronously after lesson text exists. Completeness for
# "lesson content ready" must not require these — otherwise Create lesson fails
# when videos are still queued / placeholders were not written yet.
_ASYNC_PIPELINE_BLOCK_TYPES = frozenset({"lesson_video"})


# Generation fallbacks / FE pending copy — must NOT count as real lessons.
def expected_block_count(block_flow: Optional[Sequence[str]]) -> int:
    if not block_flow:
        return 0
    return len(
        [b for b in block_flow if b and str(b).strip().lower() not in _ASYNC_PIPELINE_BLOCK_TYPES]
    )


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
    "columns",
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

    meaningful = {k: v for k, v in content.items() if not str(k).startswith("__")}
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
    """In-memory completeness check (no DB) — used by serialize + tests.

    ``order_index`` may be 0-based or 1-based (ContentGenerator writes 1-based
    sequential indexes). Match pedagogical flow slots by sorted order, not by
    assuming ``order_index == enumerate(block_flow)``.
    """
    expected = expected_block_count(block_flow)
    if expected == 0:
        return False
    rows = list(blocks or [])
    if len(rows) < expected:
        return False

    planned = [
        str(b)
        for b in (block_flow or [])
        if b and str(b).strip().lower() not in _ASYNC_PIPELINE_BLOCK_TYPES
    ]
    if not planned:
        return False

    sorted_rows = sorted(
        rows,
        key=lambda b: (
            int(getattr(b, "order_index", 10**9))
            if getattr(b, "order_index", None) is not None
            else 10**9
        ),
    )
    if len(sorted_rows) < len(planned):
        return False

    for i, _bt in enumerate(planned):
        block = sorted_rows[i]
        if not block_content_is_populated(getattr(block, "content", None)):
            return False
    return True


def module_has_complete_content(
    db: Session,
    module: Any,
    *,
    min_ratio: float = 1.0,
) -> bool:
    """
    True when the module has enough pedagogical content blocks matching its planned flow.

    Purely a content-completeness check — does NOT read module.status, since
    callers (e.g. ContentGenerator.generate_content) use this result to DECIDE
    module.status. Checking status here would make that circular: a freshly
    scaffolded module starts as "draft", so gating on status=="ready" means
    this always returns False on first generation, regardless of how much
    content actually landed.

    ``lesson_video`` slots are excluded: they are filled by the course-video
    pipeline after text generation and must not block library job success.
    """
    del min_ratio  # full coverage required
    flow = list(getattr(module, "block_flow", None) or [])
    blocks = (
        db.query(HatchModuleContentBlock)
        .filter(
            HatchModuleContentBlock.module_id == module.id,
            ~HatchModuleContentBlock.block_type.in_(list(_ASYNC_PIPELINE_BLOCK_TYPES)),
        )
        .all()
    )
    return module_blocks_have_complete_content(blocks, flow)
