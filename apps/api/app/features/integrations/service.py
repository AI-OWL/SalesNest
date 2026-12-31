"""Unified integrations service — real Postgres reads/writes only."""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import secrets
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import or_, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db_session
from app.core.security import encrypt_credentials
from app.models.crm_connections import CRMConnection
from app.models.integrations import (
    Integration,
    IntegrationCatalog,
    IntegrationOAuthState,
    IntegrationWebhookEvent,
    McpApiKey,
)
from app.models.workspace import WorkspaceConnection, WorkspaceUserConnection

from .catalog import crm_engine_id, is_live_provider, workspace_engine_id
from .schemas import (
    IntegrationAuditOut,
    IntegrationConnectOut,
    IntegrationEventOut,
    IntegrationItemOut,
    IntegrationKpisOut,
    IntegrationListOut,
    McpKeyOut,
)

logger = logging.getLogger(__name__)

LIVE_STATUSES = {"connected", "syncing", "error", "disconnected"}
CRM_ENGINE = None
WORKSPACE_ENGINE = None
_CATALOG_CACHE: list[IntegrationCatalog] | None = None


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _crm_engine():
    global CRM_ENGINE
    if CRM_ENGINE is None:
        from app.features.crm.engine import CRMEngine

        CRM_ENGINE = CRMEngine()
    return CRM_ENGINE


def _workspace_engine():
    global WORKSPACE_ENGINE
    if WORKSPACE_ENGINE is None:
        from app.features.workspace.engine import WorkspaceEngine

        WORKSPACE_ENGINE = WorkspaceEngine()
    return WORKSPACE_ENGINE


def mcp_endpoint() -> str:
    base = (settings.MCP_PUBLIC_BASE_URL or "").rstrip("/")
    if not base:
        # Public URL is the API host; FRONTEND_URL is the app, not /api/mcp.
        api_port = getattr(settings, "API_PORT", 8000)
        base = f"http://localhost:{api_port}"
    return f"{base}/api/mcp"


def _hash_key(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _normalize_status(raw: Optional[str]) -> str:
    value = (raw or "").strip().lower()
    if value in {"connected", "syncing", "disconnected", "error"}:
        return value
    if value in {"connected_warning"}:
        return "error"
    return "not_connected"


class IntegrationsService:
    def list_integrations(
        self,
        org_id: UUID,
        user_id: UUID,
        role: str,
        *,
        search: Optional[str] = None,
        category: Optional[str] = None,
        status: Optional[str] = None,
    ) -> IntegrationListOut:
        with get_db_session() as db:
            catalog, stored, crm_rows, workspace_rows, user_rows, synced = self._list_snapshot(
                db, org_id, user_id
            )
            if not catalog:
                raise ValueError(
                    "integration_catalog is empty. Apply apps/api/migrations/integrations_platform.sql"
                )

            items: list[IntegrationItemOut] = []
            for cat in catalog:
                item = self._merge_item(
                    cat, stored.get(cat.provider), crm_rows, workspace_rows, user_rows, role
                )
                items.append(item)

            kpis = IntegrationKpisOut(
                available=len(items),
                connected=sum(1 for i in items if i.status == "connected"),
                syncing_issues=sum(
                    1 for i in items if i.status in {"syncing", "error", "disconnected"}
                ),
                deals_and_calls_synced=synced,
            )

        filtered = items
        if search:
            q = search.strip().lower()
            filtered = [
                i
                for i in filtered
                if q in i.name.lower()
                or q in i.description.lower()
                or q in i.category.lower()
                or any(q in c.lower() for c in i.capabilities)
            ]
        if category and category not in {"all", ""}:
            filtered = [i for i in filtered if i.category == category]
        if status and status not in {"all", ""}:
            if status == "live_sync":
                filtered = [i for i in filtered if i.status in {"connected", "syncing"}]
            else:
                filtered = [i for i in filtered if i.status == status]

        return IntegrationListOut(
            kpis=kpis,
            items=filtered,
            mcp_endpoint=mcp_endpoint(),
            generated_at=_now(),
        )

    def _merge_item(
        self,
        cat: IntegrationCatalog,
        stored: Optional[Any],
        crm_rows: dict[str, Any],
        workspace_rows: dict[str, Any],
        user_rows: dict[str, Any],
        role: str,
    ) -> IntegrationItemOut:
        status = "not_connected"
        last_synced = stored.last_synced_at if stored else None
        last_health = stored.last_health_check_at if stored else None
        error = stored.error_message if stored else None
        config = dict(stored.config_json or {}) if stored else {}

        crm_id = crm_engine_id(cat.provider)
        ws_id = workspace_engine_id(cat.provider)

        live_status = None
        live_sync = None
        live_error = None

        if crm_id and crm_id in crm_rows:
            row = crm_rows[crm_id]
            live_status = _normalize_status(row.status)
            live_sync = row.last_sync_at
            live_error = row.last_sync_error
        if ws_id and ws_id in workspace_rows:
            row = workspace_rows[ws_id]
            ws_status = _normalize_status(row.status)
            if live_status in {None, "not_connected", "disconnected"} or ws_status in {
                "connected",
                "syncing",
                "error",
            }:
                live_status = ws_status
                live_sync = row.last_sync_at or live_sync
                live_error = row.last_sync_error or live_error
        if ws_id and ws_id in user_rows and (role or "").lower() in {"salesrep", "rep"}:
            row = user_rows[ws_id]
            live_status = _normalize_status(row.status)
            live_sync = row.last_sync_at or live_sync
            live_error = row.last_sync_error or live_error

        if stored and stored.status in LIVE_STATUSES:
            status = stored.status
            last_synced = stored.last_synced_at or last_synced
            error = stored.error_message or error
        if live_status and live_status != "not_connected":
            status = live_status
            last_synced = live_sync or last_synced
            if live_error:
                error = live_error
                if status == "connected" and live_error:
                    status = "error"

        if cat.provider == "salesnest_mcp" and stored and stored.status == "connected":
            status = "connected"

        return IntegrationItemOut(
            provider=cat.provider,
            name=cat.name,
            description=cat.description,
            category=cat.category,
            auth_scope=cat.auth_scope,
            auth_type=cat.auth_type,
            capabilities=list(cat.capabilities or []),
            status=status,  # type: ignore[arg-type]
            live=is_live_provider(cat.provider),
            last_synced_at=last_synced,
            last_health_check_at=last_health,
            error_message=error,
            config_json=config,
            engine=cat.engine,
            engine_provider=cat.engine_provider,
        )

    def _list_snapshot(self, db: Session, org_id: UUID, user_id: UUID) -> tuple[
        list[Any],
        dict[str, Any],
        dict[str, Any],
        dict[str, Any],
        dict[str, Any],
        int,
    ]:
        payload = (
            db.execute(
                text(
                    """
                SELECT
                  (SELECT COALESCE(json_agg(json_build_object(
                      'provider', provider,
                      'name', name,
                      'description', description,
                      'category', category,
                      'auth_scope', auth_scope,
                      'auth_type', auth_type,
                      'engine', engine,
                      'engine_provider', engine_provider,
                      'capabilities', capabilities,
                      'sort_order', sort_order
                    ) ORDER BY sort_order, name), '[]'::json)
                   FROM integration_catalog) AS catalog,
                  (SELECT COALESCE(json_agg(json_build_object(
                      'provider', provider,
                      'status', status,
                      'last_synced_at', last_synced_at,
                      'last_health_check_at', last_health_check_at,
                      'error_message', error_message,
                      'config_json', config_json
                    )), '[]'::json)
                   FROM integrations WHERE org_id = :org_id) AS stored,
                  (SELECT COALESCE(json_agg(json_build_object(
                      'provider', provider,
                      'status', status,
                      'last_sync_at', last_sync_at,
                      'last_sync_error', last_sync_error
                    )), '[]'::json)
                   FROM crm_connections WHERE organization_id = :org_id) AS crm,
                  (SELECT COALESCE(json_agg(json_build_object(
                      'provider', provider,
                      'status', status,
                      'last_sync_at', last_sync_at,
                      'last_sync_error', last_sync_error
                    )), '[]'::json)
                   FROM workspace_connections WHERE organization_id = :org_id) AS workspace,
                  (SELECT COALESCE(json_agg(json_build_object(
                      'provider', provider,
                      'status', status,
                      'last_sync_at', last_sync_at,
                      'last_sync_error', last_sync_error
                    )), '[]'::json)
                   FROM workspace_user_connections
                   WHERE organization_id = :org_id AND profile_id = :user_id) AS user_rows,
                  (
                    (SELECT COUNT(*) FROM leads
                      WHERE organization_id = :org_id
                        AND source IN ('hubspot','salesforce','followupboss','pipedrive','zoho'))
                    + (SELECT COALESCE(SUM(last_sync_leads_count), 0) FROM crm_connections
                        WHERE organization_id = :org_id)
                    + (SELECT COUNT(*) FROM captured_calls WHERE organization_id = :org_id)
                    + (SELECT COUNT(*) FROM training_sessions ts
                        JOIN profiles p ON p.id = ts.user_id
                        WHERE p.organization_id = :org_id)
                  ) AS synced
                """
                ),
                {"org_id": str(org_id), "user_id": str(user_id)},
            )
            .mappings()
            .first()
            or {}
        )

        def indexed(rows: Any) -> dict[str, Any]:
            if isinstance(rows, str):
                rows = json.loads(rows)
            out: dict[str, Any] = {}
            for row in rows or []:
                item = SimpleNamespace(**row)
                for field in ("last_synced_at", "last_health_check_at", "last_sync_at"):
                    value = getattr(item, field, None)
                    if isinstance(value, str):
                        setattr(item, field, datetime.fromisoformat(value.replace("Z", "+00:00")))
                out[item.provider] = item
            return out

        catalog_raw = payload.get("catalog") or []
        if isinstance(catalog_raw, str):
            catalog_raw = json.loads(catalog_raw)
        catalog = [SimpleNamespace(**row) for row in catalog_raw]
        return (
            catalog,
            indexed(payload.get("stored")),
            indexed(payload.get("crm")),
            indexed(payload.get("workspace")),
            indexed(payload.get("user_rows")),
            int(payload.get("synced") or 0),
        )

    def _catalog_rows(self, db: Session) -> list[IntegrationCatalog]:
        global _CATALOG_CACHE
        if _CATALOG_CACHE is None:
            rows = (
                db.query(IntegrationCatalog)
                .order_by(IntegrationCatalog.sort_order.asc(), IntegrationCatalog.name.asc())
                .all()
            )
            for row in rows:
                db.expunge(row)
            _CATALOG_CACHE = rows
        return list(_CATALOG_CACHE)

    def get_catalog_row(self, db: Session, provider: str) -> IntegrationCatalog:
        row = db.query(IntegrationCatalog).filter(IntegrationCatalog.provider == provider).first()
        if not row:
            raise ValueError(f"Unknown provider: {provider}")
        return row

    def upsert_status(
        self,
        db: Session,
        org_id: UUID,
        provider: str,
        *,
        status: str,
        user_id: Optional[UUID] = None,
        error_message: Optional[str] = None,
        last_synced_at: Optional[datetime] = None,
        config_json: Optional[dict[str, Any]] = None,
        encrypted_credentials: Optional[str] = None,
        auth_scope: str = "workspace",
    ) -> Integration:
        if auth_scope == "personal":
            auth_scope = "personal_oauth"
        if status == "not_connected":
            status = "disconnected"
        row = (
            db.query(Integration)
            .filter(Integration.org_id == org_id, Integration.provider == provider)
            .first()
        )
        now = _now()
        if not row:
            row = Integration(
                org_id=org_id,
                user_id=user_id if auth_scope == "personal_oauth" else None,
                connected_by=user_id,
                provider=provider,
                auth_scope=auth_scope,
                status=status,
                config_json=config_json or {},
                encrypted_credentials=encrypted_credentials,
                error_message=error_message,
                last_synced_at=last_synced_at,
                last_health_check_at=now,
                created_at=now,
                updated_at=now,
            )
            db.add(row)
        else:
            row.status = status
            row.error_message = error_message
            row.last_health_check_at = now
            row.updated_at = now
            if last_synced_at:
                row.last_synced_at = last_synced_at
            if config_json is not None:
                row.config_json = config_json
            if encrypted_credentials is not None:
                row.encrypted_credentials = encrypted_credentials
            if status == "disconnected":
                row.encrypted_credentials = None
                row.encrypted_webhook_secret = None
        db.flush()
        return row

    def write_audit(
        self,
        db: Session,
        org_id: UUID,
        *,
        actor_id: Optional[UUID],
        actor_label: Optional[str],
        action: str,
        provider_or_tool: Optional[str],
        status: str = "ok",
        metadata: Optional[dict[str, Any]] = None,
    ) -> None:
        payload = dict(metadata or {})
        payload["status"] = status
        if provider_or_tool:
            payload["provider_or_tool"] = provider_or_tool
        db.execute(
            text(
                """
                INSERT INTO audit_logs (
                    actor_profile_id, actor_id, action, metadata, org_id, actor, resource, created_at
                ) VALUES (
                    :actor_profile_id, :actor_id, :action, CAST(:metadata AS jsonb),
                    :org_id, :actor, :resource, NOW()
                )
                """
            ),
            {
                "actor_profile_id": str(actor_id) if actor_id else None,
                "actor_id": str(actor_id) if actor_id else None,
                "action": action[:100] if action else "integration",
                "metadata": __import__("json").dumps(payload),
                "org_id": str(org_id),
                "actor": actor_label,
                "resource": provider_or_tool,
            },
        )

    async def connect(
        self,
        org_id: UUID,
        user_id: UUID,
        role: str,
        provider: str,
        *,
        api_key: Optional[str] = None,
        actor_label: Optional[str] = None,
    ) -> IntegrationConnectOut:
        with get_db_session() as db:
            cat = self.get_catalog_row(db, provider)
            auth_type = cat.auth_type
            auth_scope = cat.auth_scope

        redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/{workspace_engine_id(provider) or crm_engine_id(provider) or provider}"

        if provider == "salesnest_mcp":
            with get_db_session() as db:
                self.upsert_status(
                    db, org_id, provider, status="connected", user_id=user_id, auth_scope=auth_scope
                )
                self.write_audit(
                    db,
                    org_id,
                    actor_id=user_id,
                    actor_label=actor_label,
                    action="mcp.enable",
                    provider_or_tool=provider,
                )
            return IntegrationConnectOut(
                provider=provider,
                auth_type=auth_type,
                status="connected",
                message="SalesNest MCP Server is ready. Create an API key in the MCP tab.",
            )

        if provider in {"custom_webhooks", "data_export_api", "scorm_export"}:
            secret = api_key or secrets.token_urlsafe(32)
            encrypted = encrypt_credentials({"secret": secret})
            with get_db_session() as db:
                self.upsert_status(
                    db,
                    org_id,
                    provider,
                    status="connected",
                    user_id=user_id,
                    auth_scope=auth_scope,
                    encrypted_credentials=encrypted,
                    config_json={"issued_at": _now().isoformat()},
                )
                self.write_audit(
                    db,
                    org_id,
                    actor_id=user_id,
                    actor_label=actor_label,
                    action="integration.connect",
                    provider_or_tool=provider,
                )
            return IntegrationConnectOut(
                provider=provider,
                auth_type="api_key",
                status="connected",
                message="Connector enabled. Store the generated secret from Manage if shown.",
            )

        crm_id = crm_engine_id(provider)
        ws_id = workspace_engine_id(provider)

        if auth_type == "api_key":
            if not api_key:
                raise ValueError("API key is required")
            if crm_id:
                await _crm_engine().connect_with_api_key(org_id, crm_id, api_key)
            elif ws_id:
                await _workspace_engine().handle_api_key_connect(org_id, ws_id, api_key)
            else:
                raise ValueError(f"{provider} API-key connect is not configured on this deployment")
            with get_db_session() as db:
                self.upsert_status(
                    db, org_id, provider, status="connected", user_id=user_id, auth_scope=auth_scope
                )
                self.write_audit(
                    db,
                    org_id,
                    actor_id=user_id,
                    actor_label=actor_label,
                    action="integration.connect",
                    provider_or_tool=provider,
                )
            return IntegrationConnectOut(provider=provider, auth_type="api_key", status="connected")

        if not is_live_provider(provider):
            raise ValueError(
                f"{provider} is in the catalog. OAuth credentials for this vendor are not configured yet."
            )

        if crm_id and crm_id in {"hubspot", "salesforce"}:
            oauth = await _crm_engine().get_oauth_url(org_id, crm_id, redirect_uri)
            with get_db_session() as db:
                self._store_oauth_state(db, org_id, user_id, provider, oauth.state, redirect_uri)
            return IntegrationConnectOut(
                provider=provider,
                auth_type="oauth2",
                url=oauth.url,
                state=oauth.state,
                status="not_connected",
            )

        if ws_id:
            oauth = await _workspace_engine().get_oauth_url(org_id, ws_id, redirect_uri)
            with get_db_session() as db:
                self._store_oauth_state(db, org_id, user_id, provider, oauth.state, redirect_uri)
            return IntegrationConnectOut(
                provider=provider,
                auth_type="oauth2",
                url=oauth.url,
                state=oauth.state,
                status="not_connected",
            )

        raise ValueError(f"No live adapter for {provider}")

    def _store_oauth_state(
        self,
        db: Session,
        org_id: UUID,
        user_id: UUID,
        provider: str,
        state: str,
        redirect_uri: str,
    ) -> None:
        db.merge(
            IntegrationOAuthState(
                state_token=state[:128],
                org_id=org_id,
                user_id=user_id,
                provider=provider,
                redirect_uri=redirect_uri,
                expires_at=_now() + timedelta(minutes=10),
            )
        )

    async def complete_oauth(
        self,
        provider: str,
        code: str,
        state: str,
        *,
        actor_label: Optional[str] = None,
    ) -> IntegrationConnectOut:
        with get_db_session() as db:
            stored = (
                db.query(IntegrationOAuthState)
                .filter(IntegrationOAuthState.state_token == state[:128])
                .first()
            )
            org_id = stored.org_id if stored else None
            user_id = stored.user_id if stored else None
            redirect_uri = (
                stored.redirect_uri
                if stored
                else (
                    f"{settings.FRONTEND_URL}/settings/integrations/callback/"
                    f"{workspace_engine_id(provider) or crm_engine_id(provider) or provider}"
                )
            )
            if stored:
                stored.consumed_at = _now()

        crm_id = crm_engine_id(provider)
        ws_id = workspace_engine_id(provider)
        if crm_id and crm_id in {"hubspot", "salesforce"}:
            await _crm_engine().handle_oauth_callback(crm_id, code, state, redirect_uri)
        elif ws_id:
            await _workspace_engine().handle_oauth_callback(ws_id, code, state, redirect_uri)
        else:
            raise ValueError(f"No OAuth adapter for {provider}")

        if org_id:
            with get_db_session() as db:
                self.upsert_status(
                    db,
                    org_id,
                    provider,
                    status="connected",
                    user_id=user_id,
                    last_synced_at=_now(),
                )
                self.write_audit(
                    db,
                    org_id,
                    actor_id=user_id,
                    actor_label=actor_label,
                    action="integration.oauth_callback",
                    provider_or_tool=provider,
                )
        return IntegrationConnectOut(provider=provider, auth_type="oauth2", status="connected")

    async def sync(
        self,
        org_id: UUID,
        user_id: UUID,
        provider: str,
        *,
        actor_label: Optional[str] = None,
    ) -> IntegrationItemOut:
        with get_db_session() as db:
            cat = self.get_catalog_row(db, provider)
            self.upsert_status(db, org_id, provider, status="syncing", user_id=user_id)
            self.write_audit(
                db,
                org_id,
                actor_id=user_id,
                actor_label=actor_label,
                action="integration.sync_start",
                provider_or_tool=provider,
            )

        error: Optional[str] = None
        try:
            crm_id = crm_engine_id(provider)
            ws_id = workspace_engine_id(provider)
            if crm_id in {"hubspot", "salesforce"}:
                async for event in _crm_engine().sync_deals(org_id, crm_id):
                    if getattr(event, "type", None) == "error":
                        error = getattr(event, "message", "Sync failed")
            elif crm_id == "followupboss" or ws_id:
                target = ws_id or crm_id
                await _workspace_engine().trigger_sync(org_id, target)  # type: ignore[arg-type]
            elif provider in {
                "salesnest_mcp",
                "custom_webhooks",
                "data_export_api",
                "scorm_export",
            }:
                pass
            else:
                raise ValueError(f"{provider} has no live sync adapter")
        except Exception as exc:
            error = str(exc)
            logger.exception("Integration sync failed org=%s provider=%s", org_id, provider)

        final = "error" if error else "connected"
        with get_db_session() as db:
            self.upsert_status(
                db,
                org_id,
                provider,
                status=final,
                user_id=user_id,
                error_message=error,
                last_synced_at=None if error else _now(),
            )
            self.write_audit(
                db,
                org_id,
                actor_id=user_id,
                actor_label=actor_label,
                action="integration.sync_finish",
                provider_or_tool=provider,
                status="error" if error else "ok",
                metadata={"error": error} if error else {},
            )
            cat = self.get_catalog_row(db, provider)
            stored = (
                db.query(Integration)
                .filter(Integration.org_id == org_id, Integration.provider == provider)
                .first()
            )
            return self._merge_item(cat, stored, {}, {}, {}, "admin")

    async def disconnect(
        self,
        org_id: UUID,
        user_id: UUID,
        role: str,
        provider: str,
        *,
        actor_label: Optional[str] = None,
    ) -> None:
        crm_id = crm_engine_id(provider)
        ws_id = workspace_engine_id(provider)
        if crm_id:
            await _crm_engine().disconnect(org_id, crm_id)
        if ws_id:
            await _workspace_engine().disconnect(org_id, ws_id, profile_id=user_id, role=role)
        with get_db_session() as db:
            self.upsert_status(
                db,
                org_id,
                provider,
                status="disconnected",
                user_id=user_id,
                error_message=None,
            )
            self.write_audit(
                db,
                org_id,
                actor_id=user_id,
                actor_label=actor_label,
                action="integration.disconnect",
                provider_or_tool=provider,
            )

    def update_settings(
        self,
        org_id: UUID,
        user_id: UUID,
        provider: str,
        patch: dict[str, Any],
        *,
        actor_label: Optional[str] = None,
    ) -> IntegrationItemOut:
        with get_db_session() as db:
            cat = self.get_catalog_row(db, provider)
            row = (
                db.query(Integration)
                .filter(Integration.org_id == org_id, Integration.provider == provider)
                .first()
            )
            config = dict(row.config_json or {}) if row else {}
            config.update({k: v for k, v in patch.items() if v is not None})
            stored = self.upsert_status(
                db,
                org_id,
                provider,
                status=row.status if row else "disconnected",
                user_id=user_id,
                config_json=config,
            )
            self.write_audit(
                db,
                org_id,
                actor_id=user_id,
                actor_label=actor_label,
                action="integration.settings",
                provider_or_tool=provider,
            )
            return self._merge_item(cat, stored, {}, {}, {}, "admin")

    def list_events(
        self, org_id: UUID, provider: Optional[str] = None, limit: int = 50
    ) -> list[IntegrationEventOut]:
        with get_db_session() as db:
            q = db.query(IntegrationWebhookEvent).filter(
                or_(
                    IntegrationWebhookEvent.org_id == org_id,
                    IntegrationWebhookEvent.org_id.is_(None),
                )
            )
            if provider:
                q = q.filter(IntegrationWebhookEvent.provider == provider)
            rows = q.order_by(IntegrationWebhookEvent.received_at.desc()).limit(limit).all()
            return [
                IntegrationEventOut(
                    id=r.id,
                    provider=r.provider,
                    external_event_id=r.external_event_id,
                    event_type=r.event_type,
                    status=r.status,
                    error_message=r.error_message,
                    received_at=r.received_at,
                    processed_at=r.processed_at,
                )
                for r in rows
            ]

    def list_audit(self, org_id: UUID, limit: int = 80) -> list[IntegrationAuditOut]:
        with get_db_session() as db:
            rows = (
                db.execute(
                    text(
                        """
                    SELECT id, actor_id, actor, action, resource, metadata, created_at
                    FROM audit_logs
                    WHERE org_id = :org_id
                      AND (action LIKE 'integration.%' OR action LIKE 'mcp.%')
                    ORDER BY created_at DESC
                    LIMIT :limit
                    """
                    ),
                    {"org_id": str(org_id), "limit": limit},
                )
                .mappings()
                .all()
            )
            out: list[IntegrationAuditOut] = []
            for r in rows:
                meta = dict(r["metadata"] or {})
                out.append(
                    IntegrationAuditOut(
                        id=r["id"],
                        actor_id=r["actor_id"],
                        actor_label=r["actor"],
                        action=r["action"],
                        provider_or_tool=r["resource"] or meta.get("provider_or_tool"),
                        status=str(meta.get("status") or "ok"),
                        metadata_json=meta,
                        created_at=r["created_at"],
                    )
                )
            return out

    def create_mcp_key(
        self,
        org_id: UUID,
        user_id: UUID,
        name: str,
        scopes: str,
        *,
        actor_label: Optional[str] = None,
    ) -> McpKeyOut:
        raw = f"sn_mcp_{secrets.token_urlsafe(32)}"
        prefix = raw[:16]
        with get_db_session() as db:
            from app.features.auth.role_model import normalize_role
            from app.models.profiles import Profile

            profile = db.query(Profile).filter(Profile.id == user_id).first()
            role = normalize_role(profile.role if profile else "admin")
            role_scope = "rep" if role == "salesrep" else ("owner" if role == "owner" else "admin")
            row = McpApiKey(
                org_id=org_id,
                user_id=user_id,
                name=name,
                key_prefix=prefix,
                key_hash=_hash_key(raw),
                scopes=scopes,
                role_scope=role_scope,
                created_at=_now(),
            )
            db.add(row)
            db.flush()
            self.upsert_status(db, org_id, "salesnest_mcp", status="connected", user_id=user_id)
            self.write_audit(
                db,
                org_id,
                actor_id=user_id,
                actor_label=actor_label,
                action="mcp.key_create",
                provider_or_tool="salesnest_mcp",
                metadata={"key_prefix": prefix, "scopes": scopes},
            )
            return McpKeyOut(
                id=row.id,
                name=row.name,
                key_prefix=row.key_prefix,
                scopes=row.scopes,
                last_used_at=row.last_used_at,
                revoked_at=row.revoked_at,
                created_at=row.created_at,
                plaintext_key=raw,
            )

    def list_mcp_keys(self, org_id: UUID) -> list[McpKeyOut]:
        with get_db_session() as db:
            rows = (
                db.query(McpApiKey)
                .filter(McpApiKey.org_id == org_id)
                .order_by(McpApiKey.created_at.desc())
                .all()
            )
            return [
                McpKeyOut(
                    id=r.id,
                    name=r.name,
                    key_prefix=r.key_prefix,
                    scopes=r.scopes,
                    last_used_at=r.last_used_at,
                    revoked_at=r.revoked_at,
                    created_at=r.created_at,
                )
                for r in rows
            ]

    def revoke_mcp_key(
        self,
        org_id: UUID,
        user_id: UUID,
        key_id: UUID,
        *,
        actor_label: Optional[str] = None,
    ) -> None:
        with get_db_session() as db:
            row = (
                db.query(McpApiKey)
                .filter(McpApiKey.id == key_id, McpApiKey.org_id == org_id)
                .first()
            )
            if not row:
                raise ValueError("API key not found")
            row.revoked_at = _now()
            self.write_audit(
                db,
                org_id,
                actor_id=user_id,
                actor_label=actor_label,
                action="mcp.key_revoke",
                provider_or_tool="salesnest_mcp",
                metadata={"key_prefix": row.key_prefix},
            )

    def resolve_mcp_key(self, raw: str) -> Optional[McpApiKey]:
        digest = _hash_key(raw)
        with get_db_session() as db:
            row = db.query(McpApiKey).filter(McpApiKey.key_hash == digest).first()
            if not row:
                return None
            db.expunge(row)
            return row

    def touch_mcp_key(self, key_id: UUID) -> None:
        with get_db_session() as db:
            row = db.query(McpApiKey).filter(McpApiKey.id == key_id).first()
            if row:
                row.last_used_at = _now()

    def ingest_webhook(
        self,
        provider: str,
        raw_body: bytes,
        signature: Optional[str],
        payload: dict[str, Any],
        org_id: Optional[UUID] = None,
    ) -> dict[str, Any]:
        secret = (settings.INTEGRATIONS_WEBHOOK_SECRET or "").strip()
        if not secret:
            raise PermissionError("INTEGRATIONS_WEBHOOK_SECRET is not configured")
        expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        provided = (signature or "").removeprefix("sha256=").strip()
        if not provided or not hmac.compare_digest(expected, provided):
            raise PermissionError("Invalid webhook signature")

        external_id = str(
            payload.get("id")
            or payload.get("event_id")
            or payload.get("external_event_id")
            or hashlib.sha256(raw_body).hexdigest()
        )
        event_type = str(payload.get("type") or payload.get("event_type") or "unknown")

        with get_db_session() as db:
            resolved_org = org_id
            integration_id = None
            if resolved_org is None:
                match = (
                    db.query(Integration)
                    .filter(Integration.provider == provider, Integration.status == "connected")
                    .first()
                )
                if match:
                    resolved_org = match.org_id
                    integration_id = match.id
            if resolved_org is None:
                return {"ok": True, "duplicate": False, "id": None, "queued": False}
            existing = (
                db.query(IntegrationWebhookEvent)
                .filter(
                    IntegrationWebhookEvent.org_id == resolved_org,
                    IntegrationWebhookEvent.provider == provider,
                    IntegrationWebhookEvent.external_event_id == external_id,
                )
                .first()
            )
            if existing:
                return {"ok": True, "duplicate": True, "id": str(existing.id)}
            row = IntegrationWebhookEvent(
                org_id=resolved_org,
                integration_id=integration_id,
                provider=provider,
                external_event_id=external_id,
                event_type=event_type,
                status="received",
                payload_json=payload,
                received_at=_now(),
            )
            db.add(row)
            db.flush()
            event_id = row.id
        return {"ok": True, "duplicate": False, "id": str(event_id)}

    def mark_webhook_processed(self, event_id: UUID, *, error: Optional[str] = None) -> None:
        with get_db_session() as db:
            row = (
                db.query(IntegrationWebhookEvent)
                .filter(IntegrationWebhookEvent.id == event_id)
                .first()
            )
            if not row:
                return
            row.status = "failed" if error else "processed"
            row.error_message = error
            row.processed_at = _now()

    def run_health_checks(self) -> int:
        """Mark stale 'syncing' rows and stamp last_health_check_at from live tables."""
        checked = 0
        with get_db_session() as db:
            rows = (
                db.query(Integration)
                .filter(Integration.status.in_(("connected", "syncing", "error")))
                .all()
            )
            now = _now()
            for row in rows:
                crm = (
                    db.query(CRMConnection)
                    .filter(
                        CRMConnection.organization_id == row.org_id,
                        CRMConnection.provider == (crm_engine_id(row.provider) or row.provider),
                    )
                    .first()
                )
                ws = (
                    db.query(WorkspaceConnection)
                    .filter(
                        WorkspaceConnection.organization_id == row.org_id,
                        WorkspaceConnection.provider
                        == (workspace_engine_id(row.provider) or row.provider),
                    )
                    .first()
                )
                live = None
                err = None
                if crm:
                    live = _normalize_status(crm.status)
                    err = crm.last_sync_error
                if ws:
                    live = _normalize_status(ws.status)
                    err = ws.last_sync_error or err
                if (
                    row.status == "syncing"
                    and row.updated_at
                    and (now - row.updated_at) > timedelta(minutes=15)
                ):
                    row.status = "error"
                    row.error_message = row.error_message or "Sync timed out"
                elif live in {"connected", "error", "disconnected", "syncing"}:
                    row.status = "error" if err and live == "connected" else live
                    row.error_message = err
                elif row.provider not in {
                    "salesnest_mcp",
                    "custom_webhooks",
                    "data_export_api",
                    "scorm_export",
                }:
                    if not crm and not ws and row.status == "connected":
                        row.status = "disconnected"
                        row.error_message = "Credentials missing on health check"
                row.last_health_check_at = now
                row.updated_at = now
                checked += 1
        return checked
