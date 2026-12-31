"""Morning huddle digest — in-process scheduler, same pattern as work_board/scheduler.py."""

from __future__ import annotations

import logging
import os
import threading
import time
from datetime import datetime, timedelta, timezone

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False
_LOCK_KEY = 0x485544444C45  # "HUDDLE"
_INTERVAL_SECONDS = 300
_GRACE = timedelta(hours=3)  # skip a slot missed by a long outage


def start_morning_huddle_scheduler() -> None:
    global _started
    if _started or not settings.MORNING_HUDDLE_SCHEDULER_ENABLED:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="morning-huddle-scheduler", daemon=True).start()


def is_due(prefs, now: datetime) -> bool:
    from .service import zone

    local = now.astimezone(zone(prefs.timezone))
    if not prefs.digest_enabled or prefs.last_digest_on == local.date():
        return False
    slot = datetime.combine(local.date(), prefs.huddle_digest_time, local.tzinfo)
    return slot <= local < slot + _GRACE


def digest_body(huddle) -> str:
    drill = huddle.recommended_drill
    parts = [f"Today's drill: {drill.title}"]
    if drill.lowest_skill_score is not None:
        parts[0] += f" ({drill.lowest_skill_name} {drill.lowest_skill_score})"
    unit = huddle.aging_unit_spotlight
    if unit:
        parts.append(f"{unit.label} has been on the lot {unit.days_on_lot} days")
    n = huddle.flagged_calls.count
    if n:
        parts.append(f"{n} flagged call{'' if n == 1 else 's'} to review")
    return ". ".join(parts) + "."


def send_digest(db, prefs, now: datetime) -> int:
    from app.features.analytics_v2.scope import AnalyticsScope
    from app.features.auth.role_model import is_admin_role
    from app.features.work_board.notifications import push_work_board_notification
    from app.models.profiles import Profile

    from .service import build_huddle, zone

    prefs.last_digest_on = now.astimezone(zone(prefs.timezone)).date()
    admins = [
        p
        for p in db.query(Profile).filter(
            Profile.organization_id == prefs.rooftop_id, Profile.role != "salesrep"
        )
        if is_admin_role(p.role)
    ]
    if not admins:
        return 0
    scope = AnalyticsScope(
        prefs.rooftop_id, admins[0].id, "admin", "location", prefs.rooftop_id, None
    )
    huddle = build_huddle(db, scope, prefs, now)
    if not huddle.recommended_drill.eligible_rep_count:
        return 0
    body = digest_body(huddle)
    for profile in admins:
        push_work_board_notification(
            profile,
            notif_type="morning_huddle_digest",
            title="Your morning huddle is ready",
            body=body,
            action_url="/workspace",
            action_label="Open huddle",
        )
    return len(admins)


def run_once(now: datetime) -> None:
    from sqlalchemy import text

    from app.core.database import get_db_session
    from app.models.morning_huddle import RooftopSettings

    with get_db_session() as db:
        if not db.execute(text("SELECT to_regclass('rooftop_settings')")).scalar():
            return
        db.execute(
            text(
                """
                UPDATE roleplay_assignments a SET status = 'completed'
                WHERE a.status = 'assigned' AND EXISTS (
                    SELECT 1 FROM training_sessions s
                    WHERE s.user_id = a.rep_id AND s.status = 'completed'
                      AND s.started_at >= a.created_at
                      AND s.metadata->>'scenario_id' = a.scenario_id::text
                )
                """
            )
        )
        due = [
            p.rooftop_id
            for p in db.query(RooftopSettings).filter(RooftopSettings.digest_enabled.is_(True))
            if is_due(p, now)
        ]
    for org_id in due:
        try:
            with get_db_session() as db:
                prefs = db.get(RooftopSettings, org_id, with_for_update=True)
                if prefs and is_due(prefs, now):
                    send_digest(db, prefs, now)
        except Exception:
            logger.exception("morning huddle digest failed for org=%s", org_id)


def _loop() -> None:
    from sqlalchemy import text

    from app.core.database import engine

    time.sleep(45)
    while True:
        try:
            with engine.connect() as conn, conn.begin():
                if conn.execute(
                    text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": _LOCK_KEY}
                ).scalar():
                    run_once(datetime.now(timezone.utc))
        except Exception:
            logger.exception("morning huddle scheduler run failed")
        time.sleep(_INTERVAL_SECONDS)
