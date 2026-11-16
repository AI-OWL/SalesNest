"""Canonical Hatch module editorial-status helpers."""

from typing import Literal

HatchModuleStatus = Literal["draft", "ready", "in_review", "needs_review"]


def normalize_hatch_module_status(status: object) -> HatchModuleStatus:
    """Map persisted values. needs_review and in_review stay themselves."""
    value = str(status or "").strip().lower()
    if value in {"ready", "published"}:
        return "ready"
    if value in {"in_review", "needs_review"}:
        return value  # type: ignore[return-value]
    return "draft"
