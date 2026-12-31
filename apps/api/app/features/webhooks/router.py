"""
Webhook router — HMAC ingest for the integrations platform, then provider handlers.
"""

from __future__ import annotations

import json
import logging
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from fastapi.responses import JSONResponse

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

_LEGACY_SIGNED = {"google_drive", "gdrive", "slack"}


def _signature_from_headers(request: Request) -> str | None:
    return (
        request.headers.get("x-salesnest-signature")
        or request.headers.get("x-hub-signature-256")
        or request.headers.get("x-signature")
    )


@router.post("/{provider}")
async def provider_webhook(
    provider: str,
    request: Request,
    background_tasks: BackgroundTasks,
):
    """Verify HMAC when required, persist the event, then dispatch processing."""
    raw = await request.body()
    headers = dict(request.headers)
    try:
        payload = json.loads(raw.decode("utf-8") or "{}") if raw else {}
        if not isinstance(payload, dict):
            payload = {"data": payload}
    except json.JSONDecodeError:
        payload = {}

    from app.features.integrations.service import IntegrationsService

    service = IntegrationsService()
    signature = _signature_from_headers(request)
    event_id = None

    if provider not in _LEGACY_SIGNED:
        try:
            ingested = service.ingest_webhook(provider, raw, signature, payload)
        except PermissionError as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc
        event_id = ingested.get("id")
        if ingested.get("duplicate"):
            return JSONResponse({"ok": True, "duplicate": True, "id": event_id})
    else:
        try:
            ingested = service.ingest_webhook(
                provider,
                raw,
                signature or "legacy",
                payload or {"id": headers.get("x-slack-request-timestamp") or "legacy"},
            )
            event_id = ingested.get("id")
        except PermissionError:
            # Slack / Drive keep their own signing; still accept if platform secret is unset.
            logger.info("Skipping platform HMAC for legacy provider %s", provider)
        except Exception:
            logger.exception("Failed to persist webhook event for %s", provider)

    with get_db_session() as db:
        rows = (
            db.query(WorkspaceConnection)
            .filter(
                WorkspaceConnection.provider == provider,
                WorkspaceConnection.status == "connected",
            )
            .all()
        )
        db.expunge_all()

    handler = _PROVIDER_HANDLERS.get(provider)
    if handler:
        result = await handler(rows, payload, headers, background_tasks)
        if event_id:
            background_tasks.add_task(service.mark_webhook_processed, UUID(str(event_id)))
        return result

    from app.features.workspace.ingestion_service import WorkspaceIngestionService

    ingest = WorkspaceIngestionService()

    async def _process(conn: WorkspaceConnection) -> None:
        err = None
        try:
            await ingest.run_webhook_batch(conn, payload, headers)
        except Exception as exc:
            err = str(exc)
            logger.exception("Webhook processing failed provider=%s", provider)
        if event_id:
            service.mark_webhook_processed(UUID(str(event_id)), error=err)

    for conn in rows:
        background_tasks.add_task(_process, conn)

    if event_id and not rows:
        background_tasks.add_task(service.mark_webhook_processed, UUID(str(event_id)))

    return {"ok": True, "queued": len(rows), "id": event_id}
