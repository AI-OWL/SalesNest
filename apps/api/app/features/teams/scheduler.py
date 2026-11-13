"""In-process team reminder scheduler (advisory lock, same pattern as work_board)."""

from __future__ import annotations

import logging
import os
import threading

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False
_TEAMS_REMINDER_LOCK_KEY = 0x5445414D5352  # "TEAMSR"


def start_teams_reminder_scheduler() -> None:
    global _started
    if _started or not settings.TEAMS_REMINDER_SCHEDULER_ENABLED:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    if not settings.TEAMS_FEATURE_ENABLED:
        return
    _started = True
    threading.Thread(target=_loop, name="teams-reminder-scheduler", daemon=True).start()


def _run_once_if_leader() -> None:
    from sqlalchemy import text

    from app.core.database import engine, get_db_session

    from .reminders import run_team_reminders

    with engine.connect() as lock_conn:
        with lock_conn.begin():
            got = lock_conn.execute(
                text("SELECT pg_try_advisory_xact_lock(:k)"),
                {"k": _TEAMS_REMINDER_LOCK_KEY},
            ).scalar()
            if not got:
                logger.info("teams reminders: another instance holds the lock; skipping")
                return
            with get_db_session() as db:
                result = run_team_reminders(db)
                logger.info("teams reminders: %s", result)


def _loop() -> None:
    import time

    time.sleep(45)
    interval = max(300, int(settings.TEAMS_REMINDER_INTERVAL_SECONDS or 3600))
    while True:
        try:
            _run_once_if_leader()
        except Exception:
            logger.exception("teams reminder scheduler run failed")
        time.sleep(interval)
