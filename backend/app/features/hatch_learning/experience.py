"""Rep experience level — module visibility (lightweight, metadata-driven)."""

from __future__ import annotations

from enum import Enum
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from app.models.hatch_modules import HatchModule


class RepExperienceLevel(str, Enum):
    FRESHER = "fresher"
    JUNIOR = "junior"
    EXPERIENCED = "experienced"
    VETERAN = "veteran"


def get_profile_experience_level(onboarding_data: dict[str, Any] | None) -> RepExperienceLevel:
    raw = (onboarding_data or {}).get("hatch_experience_level") or "fresher"
    try:
        return RepExperienceLevel(str(raw).lower())
    except ValueError:
        return RepExperienceLevel.FRESHER


def _module_skill_level(module: "HatchModule") -> int:
    meta = getattr(module, "module_metadata", None) or {}
    if not isinstance(meta, dict):
        return 1
    lv = meta.get("level")
    if lv is None:
        return 1
    try:
        return int(lv)
    except (TypeError, ValueError):
        return 1


def filter_modules_for_experience(
    modules: list[Any],
    level: RepExperienceLevel,
    *,
    placement_completed: bool,
) -> list[Any]:
    """
    EXPERIENCED: hide low 'level' modules (default level=1 = show for everyone).
    VETERAN + not placement_completed: still return all modules (UI routes to placement).
    """
    if level in (RepExperienceLevel.FRESHER, RepExperienceLevel.JUNIOR):
        return modules
    if level == RepExperienceLevel.EXPERIENCED:
        return [m for m in modules if _module_skill_level(m) >= 2]
    if level == RepExperienceLevel.VETERAN and not placement_completed:
        return modules
    if level == RepExperienceLevel.VETERAN and placement_completed:
        return [
            m
            for m in modules
            if _module_skill_level(m) >= 2 or getattr(m, "archetype", None) == "arena"
        ]
    return modules
