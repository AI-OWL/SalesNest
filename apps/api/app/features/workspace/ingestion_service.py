"""
Async workspace pull/webhook ingestion — used by API (manual sync) and ingestion-worker (heartbeat).
"""

import logging
from uuid import UUID

from app.config import settings
from app.models import WorkspaceConnection
from app.workspace.connectors.registry import get_connector

from .data import WorkspaceData

logger = logging.getLogger(__name__)


class WorkspaceIngestionService:
    def __init__(self):
        self.data = WorkspaceData()

    def _connector_for(self, provider: str):
        return get_connector(
            provider,
            google_client_id=settings.GOOGLE_CLIENT_ID,
            google_client_secret=settings.GOOGLE_CLIENT_SECRET,
        )

    async def run_pull_sync(
        self, connection: WorkspaceConnection, *, trigger: str = "manual"
    ) -> int:
        connector = self._connector_for(connection.provider)
        if not connector:
            raise ValueError(f"No connector for provider: {connection.provider}")

        credentials = self.data.load_credentials(connection)
        if not credentials:
            raise ValueError("Missing credentials")

        credentials = await connector.ensure_fresh_credentials(credentials)
        run = self.data.create_sync_run(connection, trigger=trigger, mode="pull")
        ingested = 0
        cursor = dict(connection.sync_cursor or {})
        try:
            async for event in connector.fetch_events_since(credentials, cursor):
                if self.data.upsert_ingest_event(
                    organization_id=connection.organization_id,
                    connection_id=connection.id,
                    sync_run_id=run.id,
                    event=event,
                ):
                    ingested += 1
                next_token = (event.payload or {}).get("next_page_token")
                if next_token:
                    cursor["page_token"] = next_token
                if event.occurred_at:
                    cursor["modified_after"] = event.occurred_at.isoformat()

            self.data.finish_sync_run(
                run.id,
                status="success",
                events_ingested=ingested,
                cursor_after=cursor,
            )
            return ingested
        except Exception as e:
            logger.exception("Pull sync failed connection=%s", connection.id)
            self.data.finish_sync_run(
                run.id,
                status="failed",
                events_ingested=ingested,
                cursor_after=cursor,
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
        credentials = self.data.load_credentials(connection)
        if credentials:
            credentials = await connector.ensure_fresh_credentials(credentials)

        events = await connector.parse_webhook(payload, headers)
        run = self.data.create_sync_run(connection, trigger="webhook", mode="webhook")
        ingested = 0
        try:
            for event in events:
                if self.data.upsert_ingest_event(
                    organization_id=connection.organization_id,
                    connection_id=connection.id,
                    sync_run_id=run.id,
                    event=event,
                ):
                    ingested += 1
            if connection.sync_mode in ("hybrid", "pull") and credentials:
                ingested += await self._pull_after_webhook(connection, credentials, run.id)
            self.data.finish_sync_run(
                run.id,
                status="success",
                events_ingested=ingested,
                cursor_after=dict(connection.sync_cursor or {}),
            )
            return ingested
        except Exception as e:
            self.data.finish_sync_run(
                run.id,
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
        async for event in connector.fetch_events_since(credentials, cursor, page_size=25):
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
                    WorkspaceConnection.status == "connected",
                )
                .all()
            )
            connections = list(rows)

        for conn in connections:
            if conn.sync_mode in ("pull", "hybrid"):
                try:
                    total += await self.run_pull_sync(conn, trigger="scheduled")
                except Exception:
                    logger.exception("Scheduled sync failed for %s", conn.id)
        return total
