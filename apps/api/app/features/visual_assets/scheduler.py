"""Visual asset background jobs — advisory-lock in-process scheduler."""

from __future__ import annotations

import logging
import os
import threading

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False
_LOCK_KEY = 0x56495355414C33  # "VISUAL3"


def start_visual_asset_scheduler() -> None:
    global _started
    if _started or not getattr(settings, "VISUAL_ASSET_JOBS_ENABLED", False):
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="visual-asset-scheduler", daemon=True).start()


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
                return
            jobs.process_generation_queue()
            jobs.process_pending_attachments()


def _table_ready() -> bool:
    from sqlalchemy import text

    from app.core.database import engine

    with engine.connect() as conn:
        return (
            conn.execute(
                text(
                    "SELECT 1 FROM information_schema.tables "
                    "WHERE table_schema = 'public' AND table_name = 'hatch_visual_assets'"
                )
            ).first()
            is not None
        )


def _loop() -> None:
    import time

    time.sleep(30)
    interval = max(5, int(getattr(settings, "VISUAL_ASSET_JOB_INTERVAL_SECONDS", 20)))
    ready = False
    while True:
        try:
            if not ready:
                ready = _table_ready()
                if not ready:
                    logger.warning(
                        "visual asset scheduler idle: run "
                        "scripts/apply_hatch_visual_assets_migration.py --apply"
                    )
                    time.sleep(600)
                    continue
            _run_once_if_leader()
        except Exception:
            logger.exception("visual asset scheduler run failed")
        time.sleep(interval)
