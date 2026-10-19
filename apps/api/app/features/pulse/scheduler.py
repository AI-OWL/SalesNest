"""In-process Pulse jobs. Market every 6 hours, store every 12, old cards retired."""

from __future__ import annotations

import logging
import os
import threading

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False


def start_pulse_scheduler() -> None:
    global _started
    if _started or not settings.PULSE_SCHEDULER_ENABLED:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="pulse-scheduler", daemon=True).start()


# Every backend VM starts this loop; the lock keeps one VM per cycle doing the work.
# Transaction-scoped so it also holds behind the Supabase transaction pooler (6543).
_PULSE_LOCK_KEY = 0x50554C5345  # "PULSE"


def _run_once_if_leader() -> None:
    from sqlalchemy import text

    from app.database import engine, get_db_session

    from .service import PulseService

    with engine.connect() as lock_conn:
        with lock_conn.begin():
            got = lock_conn.execute(
                text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": _PULSE_LOCK_KEY}
            ).scalar()
            if not got:
                logger.info("pulse scheduler: another instance holds the lock; skipping")
                return
            with get_db_session() as db:
                PulseService(db).run_due()


def _loop() -> None:
    import time

    time.sleep(20)
    while True:
        try:
            _run_once_if_leader()
        except Exception:
            logger.exception("pulse scheduler run failed")
        time.sleep(max(settings.PULSE_MARKET_HOURS, 1) * 3600)
