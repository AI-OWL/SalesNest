"""
Slack Events API consumer — fast-handshake for incoming thread events.

Provider-specific validation should be added before production use.
"""

import logging
from typing import Any

from fastapi import BackgroundTasks

from app.features.workspace.ingestion_service import WorkspaceIngestionService
from app.models import WorkspaceConnection

logger = logging.getLogger(__name__)


async def handle_slack_webhook(
    connections: list[WorkspaceConnection],
    payload: dict[str, Any],
    headers: dict[str, str],
    background_tasks: BackgroundTasks,
) -> dict[str, Any]:
    """Queue ingestion for every connected Slack workspace."""
    service = WorkspaceIngestionService()

    async def _process(conn: WorkspaceConnection) -> None:
        await service.run_webhook_batch(conn, payload, headers)

    for conn in connections:
        background_tasks.add_task(_process, conn)

    logger.info("Slack webhook queued for %s connection(s)", len(connections))
    return {"ok": True, "queued": len(connections)}
