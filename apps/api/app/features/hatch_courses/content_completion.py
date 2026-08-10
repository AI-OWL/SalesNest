"""Helpers to decide whether a Hatch module has fully generated content."""

from __future__ import annotations

from typing import Any, Optional, Sequence

from sqlalchemy.orm import Session

from app.models.hatch_module_content_blocks import HatchModuleContentBlock

# Pipeline slots filled asynchronously after lesson text exists. Completeness for
# "lesson content ready" must not require these — otherwise Create lesson fails
# when videos are still queued / placeholders were not written yet.
_ASYNC_PIPELINE_BLOCK_TYPES = frozenset({"lesson_video"})


def expected_block_count(block_flow: Optional[Sequence[str]]) -> int:
    if not block_flow:
        return 0
    return len(
        [
            b
            for b in block_flow
            if b and str(b).strip().lower() not in _ASYNC_PIPELINE_BLOCK_TYPES
        ]
    )


def module_has_complete_content(
    db: Session,
    module: Any,
    *,
    min_ratio: float = 0.85,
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
    flow = list(getattr(module, "block_flow", None) or [])
    expected = expected_block_count(flow)
    if expected == 0:
        return False

    block_count = (
        db.query(HatchModuleContentBlock)
        .filter(
            HatchModuleContentBlock.module_id == module.id,
            ~HatchModuleContentBlock.block_type.in_(list(_ASYNC_PIPELINE_BLOCK_TYPES)),
        )
        .count()
    )
    if block_count == 0:
        return False

    threshold = max(3, int(expected * min_ratio))
    return block_count >= threshold
