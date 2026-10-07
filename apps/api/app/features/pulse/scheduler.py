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


def _loop() -> None:
    import time

    time.sleep(20)
    while True:
        try:
            from app.database import get_db_session

            from .service import PulseService

            with get_db_session() as db:
                PulseService(db).run_due()
        except Exception:
            logger.exception("pulse scheduler run failed")
        time.sleep(max(settings.PULSE_MARKET_HOURS, 1) * 3600)
