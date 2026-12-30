"""
Async workspace pull/webhook ingestion — used by API (manual sync) and ingestion-worker (heartbeat).
"""

import logging
from datetime import datetime, timedelta, timezone
from uuid import UUID

from app.models import WorkspaceConnection
from app.services.workspace_token_vault import WorkspaceTokenVault
from app.workspace.coaching.identity_enrichment import resolve_event_identity
from app.workspace.connectors.env import ConnectorEnv
from app.workspace.connectors.registry import get_connector
from app.workspace.ingestion.idempotency import _utc
from app.workspace.ingestion.masking import mask_ingest_event
from app.workspace.ingestion.structuring import attach_structured_payload

from .data import WorkspaceData
from .ingest_orchestrator import WorkspaceIngestOrchestrator

logger = logging.getLogger(__name__)

_NEWEST_FIRST = ("google_drive", "google_gmail")
_CHECK_EVERY = timedelta(minutes=15)
_RETRY_AFTER = timedelta(hours=1)


def advance_cursor(provider: str, cursor: dict, event) -> dict:
    """Move the sync cursor forward without skipping newer changes."""
    nxt = dict(cursor)
    next_token = (event.payload or {}).get("next_page_token")
    if provider in _NEWEST_FIRST:
        nxt.pop("page_token", None)  # a saved page token would only walk into older items
    elif next_token:
        nxt["page_token"] = next_token
    if event.occurred_at:
        prev = nxt.get("modified_after")
        if not prev or _utc(event.occurred_at) > _utc(datetime.fromisoformat(prev)):
            nxt["modified_after"] = event.occurred_at.isoformat()
    return nxt


def sync_due(connection, now: datetime) -> bool:
    last = _utc(connection.last_sync_at)
    gap = _RETRY_AFTER if connection.status == "error" else _CHECK_EVERY
    return last is None or now - last >= gap


class WorkspaceIngestionService:
    def __init__(self):
        self.data = WorkspaceData()
        self.token_vault = WorkspaceTokenVault(self.data)
        self.ingest_orchestrator = WorkspaceIngestOrchestrator()
        self._connector_env = ConnectorEnv.from_settings()

    def _connector_for(self, provider: str):
        return get_connector(provider, env=self._connector_env)

    async def run_pull_sync(
        self, connection: WorkspaceConnection, *, trigger: str = "manual"
    ) -> int:
        connector = self._connector_for(connection.provider)
        if not connector:
            raise ValueError(f"No connector for provider: {connection.provider}")

        credentials = await self.token_vault.load_fresh_credentials(connection)
        granted = (credentials.extra or {}).get("granted_scope") or credentials.scopes
        logger.info(
            "Workspace pull sync start provider=%s connection=%s trigger=%s granted_scope=%s",
            connection.provider,
            connection.id,
            trigger,
            granted,
        )
        run_id = self.data.create_sync_run(connection, trigger=trigger, mode="pull")
        ingested = 0
        cursor = dict(connection.sync_cursor or {})
        if connection.provider in _NEWEST_FIRST:
            cursor.pop("page_token", None)
        try:
            async for raw_event in connector.fetch_events_since(credentials, cursor):
                resolved = await resolve_event_identity(
                    raw_event,
                    organization_id=connection.organization_id,
                    credentials=credentials,
                )
                event = attach_structured_payload(mask_ingest_event(resolved))
                inserted = self.data.upsert_ingest_event(
                    organization_id=connection.organization_id,
                    connection_id=connection.id,
                    sync_run_id=run_id,
                    event=event,
                )
                if inserted:
                    ingested += 1
                cursor = advance_cursor(connection.provider, cursor, event)

            self.data.finish_sync_run(
                run_id,
                status="success",
                events_ingested=ingested,
                cursor_after=cursor,
            )
            if ingested:
                await self.ingest_orchestrator.run_post_sync(
                    organization_id=connection.organization_id,
                    connection_id=connection.id,
                    provider=connection.provider,
                    sync_run_id=run_id,
                    events_ingested=ingested,
                )
            return ingested
        except Exception as e:
            logger.exception(
                "Pull sync failed provider=%s connection=%s error=%s",
                connection.provider,
                connection.id,
                e,
            )
            self.data.finish_sync_run(
                run_id,
                status="failed",
                events_ingested=ingested,
                cursor_after=dict(connection.sync_cursor or {}),
                error_message=str(e),
            )
            raise

    async def run_webhook_batch(
        self,
        connection: WorkspaceConnection,
        payload: dict,
        headers: dict,
    ) -> int:
        connector = self._connector_for(connection.provider)
        if not connector:
            return 0
        credentials = None
        try:
            credentials = await self.token_vault.load_fresh_credentials(connection)
        except ValueError:
            credentials = None

        events = await connector.parse_webhook(payload, headers)
        run_id = self.data.create_sync_run(connection, trigger="webhook", mode="webhook")
        ingested = 0
        try:
            for raw_event in events:
                resolved = await resolve_event_identity(
                    raw_event,
                    organization_id=connection.organization_id,
                    credentials=credentials,
                )
                event = attach_structured_payload(mask_ingest_event(resolved))
                if self.data.upsert_ingest_event(
                    organization_id=connection.organization_id,
                    connection_id=connection.id,
                    sync_run_id=run_id,
                    event=event,
                ):
                    ingested += 1
            if connection.sync_mode in ("hybrid", "pull") and credentials:
                ingested += await self._pull_after_webhook(connection, credentials, run_id)
            self.data.finish_sync_run(
                run_id,
                status="success",
                events_ingested=ingested,
                cursor_after=dict(connection.sync_cursor or {}),
            )
            return ingested
        except Exception as e:
            self.data.finish_sync_run(
                run_id,
                status="failed",
                events_ingested=ingested,
                cursor_after=dict(connection.sync_cursor or {}),
                error_message=str(e),
            )
            raise

    async def _pull_after_webhook(
        self, connection: WorkspaceConnection, credentials, sync_run_id: UUID
    ) -> int:
        connector = self._connector_for(connection.provider)
        if not connector:
            return 0
        extra = 0
        cursor = dict(connection.sync_cursor or {})
        async for raw_event in connector.fetch_events_since(credentials, cursor, page_size=25):
            resolved = await resolve_event_identity(
                raw_event,
                organization_id=connection.organization_id,
                credentials=credentials,
            )
            event = attach_structured_payload(mask_ingest_event(resolved))
            if self.data.upsert_ingest_event(
                organization_id=connection.organization_id,
                connection_id=connection.id,
                sync_run_id=sync_run_id,
                event=event,
            ):
                extra += 1
        return extra

    async def heartbeat_once(self) -> int:
        """Process all watch_enabled connections — O(connections) per tick."""
        from app.database import get_db_session
        from app.models import WorkspaceConnection

        total = 0
        with get_db_session() as db:
            rows = (
                db.query(WorkspaceConnection)
                .filter(
                    WorkspaceConnection.watch_enabled.is_(True),
                    WorkspaceConnection.status.in_(("connected", "error")),
                )
                .all()
            )
            for row in rows:
                db.expunge(row)
            connections = list(rows)

        now = datetime.now(timezone.utc)
        for conn in connections:
            if conn.sync_mode in ("pull", "hybrid") and sync_due(conn, now):
                try:
                    total += await self.run_pull_sync(conn, trigger="scheduled")
                except Exception as e:
                    logger.exception("Scheduled sync failed for %s", conn.id)
                    self._record_preflight_failure(conn, e)
        return total

    def _record_preflight_failure(self, conn, error: Exception) -> None:
        """Failures before a run starts (e.g. revoked token) still need to surface and back off."""
        row = self.data.get_connection_by_id(conn.id)
        if not row or row.last_sync_at != conn.last_sync_at:
            return
        run_id = self.data.create_sync_run(row, trigger="scheduled", mode="pull")
        self.data.finish_sync_run(
            run_id,
            status="failed",
            events_ingested=0,
            cursor_after=dict(row.sync_cursor or {}),
            error_message=str(error)[:500],
        )
