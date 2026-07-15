"""Canonical Hatch module editorial-status helpers."""

from typing import Literal


HatchModuleStatus = Literal["draft", "ready"]


def normalize_hatch_module_status(status: object) -> HatchModuleStatus:
    """Map persisted legacy values into the draft/ready editorial vocabulary."""
    value = str(status or "").strip().lower()
    return "ready" if value in {"ready", "published"} else "draft"
