"""Connector status, OAuth start, browse, and import for course sources."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.core.database import get_db_session
from app.models.course_builder import ConnectorAccount
from app.models.crm_connections import CRMConnection
from app.models.workspace import WorkspaceConnection

logger = logging.getLogger(__name__)

PROVIDERS = ("google_drive", "notion", "confluence", "sharepoint", "salesforce", "gong")
LIVE_OAUTH = {"google_drive", "salesforce"}


def _map_status(raw: Optional[str]) -> str:
    value = (raw or "").lower()
    if value in {"connected", "active", "ok"}:
        return "connected"
    if value in {"expired", "error", "revoked"}:
        return "expired"
    return "disconnected"


def _live_status(
    db, organization_id: UUID, provider: str
) -> tuple[str, Optional[datetime], Optional[str]]:
    if provider == "salesforce":
        row = (
            db.query(CRMConnection)
            .filter(
                CRMConnection.organization_id == organization_id,
                CRMConnection.provider == "salesforce",
            )
            .first()
        )
        if row:
            return _map_status(row.status), getattr(row, "updated_at", None), str(row.id)
    if provider == "google_drive":
        row = (
            db.query(WorkspaceConnection)
            .filter(
                WorkspaceConnection.organization_id == organization_id,
                WorkspaceConnection.provider == "google_drive",
            )
            .first()
        )
        if row:
            return _map_status(row.status), row.last_sync_at, str(row.id)
    return "disconnected", None, None


def list_connectors(organization_id: UUID) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    with get_db_session() as db:
        stored = {
            row.provider: row
            for row in db.query(ConnectorAccount)
            .filter(ConnectorAccount.organization_id == organization_id)
            .all()
        }
        for provider in PROVIDERS:
            live_status, live_sync, token_ref = _live_status(db, organization_id, provider)
            row = stored.get(provider)
            status = (
                live_status
                if live_status != "disconnected"
                else (row.status if row else "disconnected")
            )
            last_synced = live_sync or (row.last_synced_at if row else None)
            message = None
            if provider not in LIVE_OAUTH and status != "connected":
                message = "OAuth for this provider is not configured on this deployment. Upload an export instead."
            out.append(
                {
                    "provider": provider,
                    "status": status,
                    "last_synced_at": last_synced,
                    "live_oauth": provider in LIVE_OAUTH,
                    "message": message,
                    "encrypted_tokens_ref": token_ref
                    or (row.encrypted_tokens_ref if row else None),
                }
            )
            if row is None:
                db.add(
                    ConnectorAccount(
                        organization_id=organization_id,
                        provider=provider,
                        status=status,
                        encrypted_tokens_ref=token_ref,
                        last_synced_at=last_synced,
                    )
                )
            else:
                row.status = status
                row.last_synced_at = last_synced
                if token_ref:
                    row.encrypted_tokens_ref = token_ref
    return out


async def start_oauth(
    organization_id: UUID, user_id: UUID, role: str, provider: str
) -> Dict[str, Any]:
    if provider not in PROVIDERS:
        raise ValueError("Unknown connector")
    if provider not in LIVE_OAUTH:
        return {
            "provider": provider,
            "url": None,
            "status": "disconnected",
            "message": "OAuth for this provider is not configured. Upload a file export or connect Google Drive / Salesforce.",
        }
    from app.features.integrations.service import IntegrationsService

    result = await IntegrationsService().connect(organization_id, user_id, role, provider)
    return {
        "provider": provider,
        "url": getattr(result, "url", None),
        "status": "connected" if getattr(result, "status", "") == "connected" else "disconnected",
        "message": None,
    }


def disconnect_connector(organization_id: UUID, provider: str) -> Dict[str, Any]:
    if provider not in PROVIDERS:
        raise ValueError("Unknown connector")
    with get_db_session() as db:
        row = (
            db.query(ConnectorAccount)
            .filter(
                ConnectorAccount.organization_id == organization_id,
                ConnectorAccount.provider == provider,
            )
            .first()
        )
        if row:
            row.status = "disconnected"
            row.encrypted_tokens_ref = None
            row.updated_at = datetime.now(timezone.utc)
    return {"provider": provider, "status": "disconnected"}


async def browse_connector(
    organization_id: UUID, provider: str, query: str = ""
) -> List[Dict[str, Any]]:
    if provider not in PROVIDERS:
        raise ValueError("Unknown connector")
    items: List[Dict[str, Any]] = []
    if provider == "google_drive":
        items = await _browse_drive(organization_id, query)
    elif provider == "salesforce":
        items = _browse_salesforce_playbooks(organization_id, query)
    elif provider == "gong":
        items = _browse_gong(organization_id, query)
    else:
        items = _browse_workspace_chunks(organization_id, provider, query)
    return items


async def _browse_drive(organization_id: UUID, query: str) -> List[Dict[str, Any]]:
    try:
        from app.features.workspace.data import WorkspaceData
        from app.services.workspace_token_vault import WorkspaceTokenVault
        from app.workspace.connectors.env import ConnectorEnv
        from app.workspace.connectors.registry import get_connector

        data = WorkspaceData()
        with get_db_session() as db:
            connection = (
                db.query(WorkspaceConnection)
                .filter(
                    WorkspaceConnection.organization_id == organization_id,
                    WorkspaceConnection.provider == "google_drive",
                )
                .first()
            )
            if not connection or _map_status(connection.status) != "connected":
                raise PermissionError("Google Drive is not connected")
            vault = WorkspaceTokenVault(data)
            credentials = await vault.load_fresh_credentials(connection)
        connector = get_connector("google_drive", env=ConnectorEnv.from_settings())
        if not connector:
            return []
        files = (
            await connector.search(credentials, query, limit=30)
            if query
            else await connector.list_resources(credentials, limit=30)
        )
        return [
            {
                "external_id": str(item.get("id")),
                "title": item.get("name") or "Drive file",
                "mime_type": item.get("mimeType"),
                "modified_at": item.get("modifiedTime"),
                "url": item.get("webViewLink"),
            }
            for item in files
        ]
    except PermissionError:
        raise
    except Exception as exc:
        logger.warning("drive browse failed: %s", exc)
        message = str(exc).lower()
        if "expired" in message or "invalid_grant" in message or "401" in message:
            raise PermissionError("Google Drive token expired. Reconnect to continue.") from exc
        return []


def _browse_salesforce_playbooks(organization_id: UUID, query: str) -> List[Dict[str, Any]]:
    return _browse_workspace_chunks(organization_id, "salesforce", query)


def _browse_gong(organization_id: UUID, query: str) -> List[Dict[str, Any]]:
    try:
        from app.models.call_capture import CapturedCall
    except Exception:
        return []
    items: List[Dict[str, Any]] = []
    with get_db_session() as db:
        rows = (
            db.query(CapturedCall)
            .filter(CapturedCall.organization_id == organization_id)
            .order_by(CapturedCall.created_at.desc())
            .limit(30)
            .all()
        )
        needle = query.lower().strip()
        for row in rows:
            title = (
                getattr(row, "title", None) or getattr(row, "subject", None) or "Call transcript"
            )
            if needle and needle not in str(title).lower():
                continue
            items.append(
                {
                    "external_id": str(row.id),
                    "title": str(title),
                    "mime_type": "text/plain",
                    "modified_at": (
                        row.created_at.isoformat() if getattr(row, "created_at", None) else None
                    ),
                    "url": None,
                }
            )
    return items


def _browse_workspace_chunks(
    organization_id: UUID, provider: str, query: str
) -> List[Dict[str, Any]]:
    try:
        from app.models.workspace import WorkspaceDocumentChunk
    except Exception:
        return []
    items: List[Dict[str, Any]] = []
    seen = set()
    with get_db_session() as db:
        q = db.query(WorkspaceDocumentChunk).filter(
            WorkspaceDocumentChunk.organization_id == organization_id
        )
        rows = q.limit(80).all()
        needle = query.lower().strip()
        for row in rows:
            external_id = str(getattr(row, "external_file_id", "") or row.id)
            if external_id in seen:
                continue
            title = getattr(row, "title", None) or getattr(row, "filename", None) or external_id
            blob = f"{title} {getattr(row, 'content_text', '')}".lower()
            if needle and needle not in blob:
                continue
            seen.add(external_id)
            items.append(
                {
                    "external_id": external_id,
                    "title": str(title),
                    "mime_type": "text/plain",
                    "modified_at": None,
                    "url": None,
                    "preview": (getattr(row, "content_text", "") or "")[:400],
                }
            )
    return items[:30]


def load_import_text(organization_id: UUID, provider: str, item: Dict[str, Any]) -> str:
    preview = (item.get("preview") or item.get("content") or "").strip()
    if preview:
        return preview
    if provider == "gong":
        return _gong_transcript(organization_id, item.get("external_id") or "")
    chunks = _browse_workspace_chunks(organization_id, provider, "")
    for chunk in chunks:
        if chunk.get("external_id") == item.get("external_id") and chunk.get("preview"):
            return str(chunk["preview"])
    title = item.get("title") or "Imported document"
    url = item.get("url")
    return f"{title}\n{url or ''}".strip()


def _gong_transcript(organization_id: UUID, call_id: str) -> str:
    try:
        from uuid import UUID as _UUID

        from app.models.call_capture import CapturedCall, CapturedCallTranscript

        cid = _UUID(str(call_id))
    except Exception:
        return ""
    with get_db_session() as db:
        segments = (
            db.query(CapturedCallTranscript)
            .filter(CapturedCallTranscript.captured_call_id == cid)
            .all()
        )
        if segments:
            return "\n".join(str(row.text or "") for row in segments if row.text)
        call = db.query(CapturedCall).filter(CapturedCall.id == cid).first()
        if call:
            return str(getattr(call, "title", "") or "")
    return ""
