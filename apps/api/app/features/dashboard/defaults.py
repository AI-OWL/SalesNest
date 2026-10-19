"""Default metric selection so the chart is never empty on first load."""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from . import constants
from .data_access import count_reps_in_active_ramp_window
from .metric_registry import filter_valid_metric_keys
from .preferences import get_saved_chart_preference

logger = logging.getLogger(__name__)


def get_default_metrics_for_admin(
    db: Session,
    org_id: UUID,
    dealership_id: UUID,
    user_id: UUID,
) -> list[str]:
    # 1. Saved preference always wins if present
    saved = get_saved_chart_preference(db, user_id, dealership_id)
    if saved and saved.get("selected_metrics"):
        valid, deprecated = filter_valid_metric_keys(list(saved["selected_metrics"]))
        for key in deprecated:
            logger.warning(
                "Saved chart preference references removed metric %s for user=%s dealership=%s",
                key,
                user_id,
                dealership_id,
            )
        if valid:
            return valid[: constants.MAX_SELECTED_METRICS]
        # Fall through to org-state defaults when all slots were deprecated

    # 2. Auto-select based on org state
    active_ramp_count = count_reps_in_active_ramp_window(db, dealership_id or org_id)
    if active_ramp_count >= constants.ACTIVE_RAMP_DEFAULT_THRESHOLD:
        defaults = ["ramp_speed", "readiness_score"]
    else:
        defaults = ["close_rate", "revenue_per_rep"]
    return defaults


def resolve_metrics_selection(
    db: Session,
    org_id: UUID,
    dealership_id: UUID,
    user_id: UUID,
    requested: Optional[list[str]],
) -> list[str]:
    if requested:
        valid, deprecated = filter_valid_metric_keys(requested)
        for key in deprecated:
            logger.warning("Requested unknown metric %s — ignored", key)
        if valid:
            return valid[: constants.MAX_SELECTED_METRICS]
    return get_default_metrics_for_admin(db, org_id, dealership_id, user_id)
