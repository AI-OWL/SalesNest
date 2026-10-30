"""Work Board weekly digest — in-process scheduler.

Follows the same pattern as `app/features/pulse/scheduler.py`: every backend VM
starts the loop, a Postgres advisory lock keeps only one VM doing the work per
cycle, and the job itself runs once a day checking which profiles are due.
"""

from __future__ import annotations

import logging
import os
import threading

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False
_WORK_BOARD_LOCK_KEY = 0x574F524B424F  # "WORKBO" as hex bytes — fits in a signed bigint


def start_work_board_scheduler() -> None:
    global _started
    if _started or not settings.WORK_BOARD_SCHEDULER_ENABLED:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="work-board-scheduler", daemon=True).start()


def _run_once_if_leader() -> None:
    from sqlalchemy import text

    from app.core.database import engine, get_db_session

    from .digest import send_due_digests

    with engine.connect() as lock_conn:
        with lock_conn.begin():
            got = lock_conn.execute(
                text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": _WORK_BOARD_LOCK_KEY}
            ).scalar()
            if not got:
                logger.info("work board scheduler: another instance holds the lock; skipping")
                return
            with get_db_session() as db:
                send_due_digests(db)


def _loop() -> None:
    import time

    time.sleep(30)
    while True:
        try:
            _run_once_if_leader()
        except Exception:
            logger.exception("work board scheduler run failed")
        time.sleep(24 * 3600)
