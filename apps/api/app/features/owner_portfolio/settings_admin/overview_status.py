"""Map store onboarding/active status for Settings ↔ Portfolio Overview."""

from __future__ import annotations

from typing import Any, Optional

from app.models.organizations import Organization

from .types import StoreStatus


def infer_store_status(*, unit: Organization, metrics: Optional[Any] = None) -> str:
    """
    Align with Portfolio Overview "gathering data" (data_insufficient):
    thin / new stores → onboarding; otherwise active.
    """
    if metrics is not None:
        # StoreRowOut-like: no avg_onboarding_days and zero activity → onboarding
        avg_days = getattr(metrics, "avg_onboarding_days", None)
        hires = getattr(metrics, "active_new_hires", None)
        completion = getattr(metrics, "module_completion_pct", None)
        if (
            avg_days is None
            and (hires is None or hires == 0)
            and (completion is None or completion == 0)
        ):
            return StoreStatus.ONBOARDING.value

    # Brand-new units without settings override → onboarding until data arrives
    settings = unit.settings if isinstance(unit.settings, dict) else {}
    if settings.get("settings_admin_force_active"):
        return StoreStatus.ACTIVE.value
    if settings.get("portfolio_onboarding") is True:
        return StoreStatus.ONBOARDING.value

    return StoreStatus.ACTIVE.value
