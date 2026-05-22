"""Helpers to decide whether a Hatch module has fully generated content."""

from __future__ import annotations

from typing import Any, List, Optional, Sequence
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.hatch_module_content_blocks import HatchModuleContentBlock


def expected_block_count(block_flow: Optional[Sequence[str]]) -> int:
    if not block_flow:
        return 0
    return len([b for b in block_flow if b])


def module_has_complete_content(
    db: Session,
    module: Any,
    *,
    min_ratio: float = 0.85,
) -> bool:
    """
    True when the module has enough content blocks matching its planned flow.
    """
    flow = list(getattr(module, "block_flow", None) or [])
    expected = expected_block_count(flow)
    if expected == 0:
        return False

    block_count = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == module.id)
        .count()
    )
    if block_count == 0:
        return False

    status = (getattr(module, "status", None) or "").lower()
    if status != "ready":
        return False

    threshold = max(3, int(expected * min_ratio))
    return block_count >= threshold
