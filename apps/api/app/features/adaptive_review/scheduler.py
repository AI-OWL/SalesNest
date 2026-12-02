"""Adaptive review background jobs — advisory-lock in-process scheduler."""

from __future__ import annotations

import logging
import os
import threading

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False
_LOCK_KEY = 0x41524556494557  # "AREVIEW"


def start_adaptive_review_scheduler() -> None:
    global _started
    if _started or not getattr(settings, "ADAPTIVE_REVIEW_SCHEDULER_ENABLED", False):
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="adaptive-review-scheduler", daemon=True).start()


def _run_once_if_leader() -> None:
    from sqlalchemy import text

    from app.core.database import engine

    from . import jobs

    with engine.connect() as lock_conn:
        with lock_conn.begin():
            got = lock_conn.execute(
                text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": _LOCK_KEY}
            ).scalar()
            if not got:
                logger.info("adaptive review scheduler: lock held elsewhere; skip")
                return
            if getattr(settings, "ADAPTIVE_REVIEW_NOTIFICATIONS_ENABLED", False):
                jobs.schedule_notifications()
                jobs.dispatch_pending_notifications()
            jobs.recompute_mastery()
            jobs.course_checkin_scheduler()
            jobs.generate_missing_questions()


def _loop() -> None:
    import time

    time.sleep(45)
    while True:
        try:
            _run_once_if_leader()
        except Exception:
            logger.exception("adaptive review scheduler run failed")
        time.sleep(3600)
