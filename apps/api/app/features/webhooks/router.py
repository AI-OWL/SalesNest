"""
Webhook router — directs incoming webhook paths to provider-specific handlers.
"""

import logging

from fastapi import APIRouter, BackgroundTasks, Request

from app.core.database import get_db_session
from app.models import WorkspaceConnection

from .gdrive_events import handle_gdrive_webhook
from .slack_events import handle_slack_webhook

logger = logging.getLogger(__name__)
router = APIRouter()

_PROVIDER_HANDLERS = {
    "google_drive": handle_gdrive_webhook,
    "gdrive": handle_gdrive_webhook,
    "slack": handle_slack_webhook,
}


@router.post("/{provider}")
async def provider_webhook(
    provider: str,
    request: Request,
    background_tasks: BackgroundTasks,
):
    """
    Public webhook endpoint — validate provider-specific secrets in production.
    """
    if request.url.path.startswith("/api/webhooks/"):
        from app.features.integrations.adapters import ADAPTERS

        if provider in ADAPTERS:  # signature-verified integrations pipeline
            from app.features.revenue.connect_routes import public_hook

            return await public_hook(provider, request)
    content_type = request.headers.get("content-type", "")
    payload = await request.json() if content_type.startswith("application/json") else {}
    headers = dict(request.headers)

    with get_db_session() as db:
        rows = (
            db.query(WorkspaceConnection)
            .filter(
                WorkspaceConnection.provider == provider,
                WorkspaceConnection.status == "connected",
            )
            .all()
        )

    handler = _PROVIDER_HANDLERS.get(provider)
    if handler:
        return await handler(rows, payload, headers, background_tasks)

    # Generic fallback for providers without a dedicated handler yet
    from app.features.workspace.ingestion_service import WorkspaceIngestionService

    service = WorkspaceIngestionService()

    async def _process(conn: WorkspaceConnection) -> None:
        await service.run_webhook_batch(conn, payload, headers)

    for conn in rows:
        background_tasks.add_task(_process, conn)

    return {"ok": True, "queued": len(rows)}
