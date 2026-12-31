"""Background health checks for unified integrations."""

from __future__ import annotations

import logging
import os
import threading
import time

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False
_LOCK_KEY = 0x494E5447484C  # "INTGHL"


def start_integrations_health_scheduler() -> None:
    global _started
    if _started or not settings.INTEGRATIONS_HEALTH_SCHEDULER_ENABLED:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="integrations-health", daemon=True).start()


def _loop() -> None:
    interval = max(30, int(settings.INTEGRATIONS_HEALTH_INTERVAL_SECONDS or 120))
    while True:
        try:
            _run_once_if_leader()
        except Exception:
            logger.exception("Integrations health scheduler cycle failed")
        time.sleep(interval)


def _run_once_if_leader() -> None:
    from sqlalchemy import text

    from app.core.database import engine

    from .service import IntegrationsService

    with engine.connect() as lock_conn:
        with lock_conn.begin():
            acquired = lock_conn.execute(
                text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": _LOCK_KEY}
            ).scalar()
            if not acquired:
                return
            checked = IntegrationsService().run_health_checks()
            logger.info("Integrations health checked %s rows", checked)
