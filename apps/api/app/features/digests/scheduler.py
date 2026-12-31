"""In-process trigger for daily digests. Same pattern as morning_huddle."""

from __future__ import annotations

import logging
import os
import threading
import time

from sqlalchemy import text

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False
_LOCK_KEY = 0x444947455354  # "DIGEST"
_INTERVAL_SECONDS = 300


def start_digest_scheduler() -> None:
    global _started
    if _started or not settings.DIGEST_SCHEDULER_ENABLED:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="digest-scheduler", daemon=True).start()


def _loop() -> None:
    from app.core.database import engine

    from .service import run_due

    time.sleep(75)
    while True:
        try:
            with engine.connect() as conn, conn.begin():
                ready = conn.execute(
                    text(
                        "SELECT to_regclass('digest_schedules') IS NOT NULL "
                        "AND pg_try_advisory_xact_lock(:k)"
                    ),
                    {"k": _LOCK_KEY},
                ).scalar()
                if ready:
                    run_due(budget=_INTERVAL_SECONDS)
        except Exception:
            logger.exception("digest scheduler run failed")
        time.sleep(_INTERVAL_SECONDS)
