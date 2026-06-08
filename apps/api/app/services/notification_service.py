"""
WebSocket dispatch, Slack alerts, and notification fan-out (delegates to feature modules).
"""

from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger(__name__)


def notify_admins_module_completed(
    db: Any,
    *,
    organization_id: Any,
    rep_profile: Any,
    module_title: str,
    module_id: str,
    performance: dict[str, Any],
) -> int:
    """Notify org admins when a rep completes a Hatch module."""
    from app.ai_orchestrator.hatch.notifications.admin_module_complete import (
        notify_admins_module_completed as _notify,
    )

    return _notify(
        db,
        organization_id=organization_id,
        rep_profile=rep_profile,
        module_title=module_title,
        module_id=module_id,
        performance=performance,
    )


def log_notification_event(channel: str, payload: dict[str, Any]) -> None:
    """Structured log for notification events (DLQ / retry wiring goes here)."""
    logger.info("notification channel=%s payload_keys=%s", channel, list(payload.keys()))
