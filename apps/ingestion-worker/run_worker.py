#!/usr/bin/env python3
"""
Workspace ingestion heartbeat — polls watch_enabled connections on an interval.

Run from repo root:
  cd apps/api && source venv/bin/activate && pip install -r requirements.txt
  python ../ingestion-worker/run_worker.py
"""

import asyncio
import logging
import sys
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1] / "api"
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

from app.config import settings  # noqa: E402
from app.core.logging_config import configure_logging  # noqa: E402
from app.features.workspace.ingestion_service import WorkspaceIngestionService  # noqa: E402

configure_logging(level=logging.INFO)
logger = logging.getLogger("ingestion-worker")


async def heartbeat_loop() -> None:
    service = WorkspaceIngestionService()
    interval = max(60, int(settings.WORKSPACE_SYNC_INTERVAL_SECONDS))
    logger.info("Ingestion worker started interval=%ss", interval)
    while True:
        try:
            count = await service.heartbeat_once()
            logger.info("Heartbeat complete events_cycle=%s", count)
        except Exception:
            logger.exception("Heartbeat failed")
        await asyncio.sleep(interval)


if __name__ == "__main__":
    asyncio.run(heartbeat_loop())
