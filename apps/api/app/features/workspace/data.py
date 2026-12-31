import logging
from datetime import datetime
from typing import List, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.crm.encryption import decrypt_credentials, encrypt_credentials
from app.models import (
    AgentMemoryEntry,
    OrgMcpToolRegistry,
    WorkspaceConnection,
    WorkspaceIngestEvent,
    WorkspaceSyncRun,
)
from app.workspace.contracts import ConnectorCredentials
from app.workspace.ingestion.idempotency import event_changed

from .dto import McpToolRegistryItem, WorkspaceConnectionResponse

logger = logging.getLogger(__name__)

DEFAULT_GOOGLE_DRIVE_TOOLS = [
    {
        "tool_id": "google_drive_list_files",
        "connector_provider": "google_drive",
        "mcp_server_id": "mcp-google-drive",
        "display_name": "List Google Drive files",
        "description": "List recently modified files in connected Drive.",
    },
    {
        "tool_id": "google_drive_search",
        "connector_provider": "google_drive",
        "mcp_server_id": "mcp-google-drive",
        "display_name": "Search Google Drive",
        "description": "Full-text search across connected Drive files.",
    },
]


class WorkspaceData:
    def connection_to_response(self, row: WorkspaceConnection) -> WorkspaceConnectionResponse:
        return WorkspaceConnectionResponse(
            id=row.id,
            organization_id=row.organization_id,
            provider=row.provider,
            connection_kind=row.connection_kind,
            status=row.status,
            watch_enabled=bool(row.watch_enabled),
            sync_mode=row.sync_mode or "pull",
            mcp_server_id=row.mcp_server_id,
            last_sync_at=row.last_sync_at,
            last_sync_status=row.last_sync_status,
            last_sync_error=row.last_sync_error,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )

    async def get_connections(self, organization_id: UUID) -> List[WorkspaceConnectionResponse]:
        try:
            with get_db_session() as db:
                rows = (
                    db.query(WorkspaceConnection)
                    .filter(
                        WorkspaceConnection.organization_id == organization_id,
                        # On-demand knowledge base connectors; managed in the admin portal.
                        WorkspaceConnection.connection_kind != "documents",
                    )
                    .all()
                )
                return [self.connection_to_response(r) for r in rows]
        except Exception as e:
            err = str(e).lower()
            if "workspace_connections" in err and "does not exist" in err:
                logger.warning(
                    "workspace_connections table missing — run migrations/workspace_integrations.sql"
                )
                return []
            raise

    async def get_connection(
        self, organization_id: UUID, provider: str
    ) -> Optional[WorkspaceConnectionResponse]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceConnection)
                .filter(
                    WorkspaceConnection.organization_id == organization_id,
                    WorkspaceConnection.provider == provider,
                )
                .first()
            )
            return self.connection_to_response(row) if row else None

    def get_connection_row(
        self, organization_id: UUID, provider: str
    ) -> Optional[WorkspaceConnection]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceConnection)
                .filter(
                    WorkspaceConnection.organization_id == organization_id,
                    WorkspaceConnection.provider == provider,
                )
                .first()
            )
            if row:
                db.expunge(row)
            return row

    def get_connection_id(self, organization_id: UUID, provider: str) -> Optional[UUID]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceConnection.id)
                .filter(
                    WorkspaceConnection.organization_id == organization_id,
                    WorkspaceConnection.provider == provider,
                )
                .first()
            )
            return row[0] if row else None

    def get_connection_by_id(self, connection_id: UUID) -> Optional[WorkspaceConnection]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceConnection)
                .filter(WorkspaceConnection.id == connection_id)
                .first()
            )
            if row:
                db.expunge(row)
            return row

    async def upsert_credentials(
        self,
        organization_id: UUID,
        provider: str,
        credentials: ConnectorCredentials,
        *,
        sync_mode: str = "hybrid",
        mcp_server_id: Optional[str] = None,
        connection_kind: str = "workspace",
    ) -> WorkspaceConnectionResponse:
        creds_dict = credentials.model_dump(mode="json")
        encrypted = encrypt_credentials(creds_dict)

        with get_db_session() as db:
            row = (
                db.query(WorkspaceConnection)
                .filter(
                    WorkspaceConnection.organization_id == organization_id,
                    WorkspaceConnection.provider == provider,
                )
                .first()
            )
            if row:
                if row.status == "disconnected":
                    row.watch_enabled = True
                # Token refresh keeps "pull"; a fresh connect here takes over an on-demand row.
                if row.connection_kind == "documents" and sync_mode == "hybrid":
                    row.connection_kind, row.watch_enabled = connection_kind, True
                row.credentials_encrypted = encrypted
                row.status = "connected"
                row.sync_mode = sync_mode
                row.mcp_server_id = mcp_server_id or row.mcp_server_id
                row.last_sync_error = None
                row.last_sync_status = None
                row.updated_at = datetime.utcnow()
            else:
                row = WorkspaceConnection(
                    organization_id=organization_id,
                    provider=provider,
                    connection_kind=connection_kind,
                    status="connected",
                    credentials_encrypted=encrypted,
                    watch_enabled=True,
                    sync_mode=sync_mode,
                    mcp_server_id=mcp_server_id or f"mcp-{provider}",
                )
                db.add(row)
            db.flush()
            db.refresh(row)
            self._ensure_default_tools(db, organization_id, provider)
            return self.connection_to_response(row)

    def _ensure_default_tools(self, db, organization_id: UUID, provider: str) -> None:
        specs = []
        if provider == "google_drive":
            specs = DEFAULT_GOOGLE_DRIVE_TOOLS
        elif provider in ("hubspot", "salesforce", "followupboss", "google_gmail", "slack"):
            specs = [
                {
                    "tool_id": f"{provider}_list_resources",
                    "connector_provider": provider,
                    "mcp_server_id": f"mcp-{provider.replace('_', '-')}",
                    "display_name": f"List {provider.replace('_', ' ').title()} resources",
                    "description": f"List recent records from connected {provider}.",
                }
            ]
        if not specs:
            return
        for spec in specs:
            exists = (
                db.query(OrgMcpToolRegistry)
                .filter(
                    OrgMcpToolRegistry.organization_id == organization_id,
                    OrgMcpToolRegistry.tool_id == spec["tool_id"],
                )
                .first()
            )
            if not exists:
                db.add(
                    OrgMcpToolRegistry(
                        organization_id=organization_id,
                        tool_id=spec["tool_id"],
                        connector_provider=spec["connector_provider"],
                        mcp_server_id=spec["mcp_server_id"],
                        display_name=spec["display_name"],
                        description=spec["description"],
                        enabled=True,
                    )
                )

    def load_credentials(self, row: WorkspaceConnection) -> Optional[ConnectorCredentials]:
        raw = decrypt_credentials(row.credentials_encrypted or "")
        if not raw:
            return None
        return ConnectorCredentials.model_validate(raw)

    async def update_settings(
        self,
        organization_id: UUID,
        provider: str,
        *,
        watch_enabled: Optional[bool] = None,
        sync_mode: Optional[str] = None,
    ) -> Optional[WorkspaceConnectionResponse]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceConnection)
                .filter(
                    WorkspaceConnection.organization_id == organization_id,
                    WorkspaceConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return None
            if watch_enabled is not None:
                row.watch_enabled = watch_enabled
            if sync_mode is not None:
                row.sync_mode = sync_mode
            row.updated_at = datetime.utcnow()
            db.flush()
            db.refresh(row)
            return self.connection_to_response(row)

    async def disconnect(self, organization_id: UUID, provider: str) -> bool:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceConnection)
                .filter(
                    WorkspaceConnection.organization_id == organization_id,
                    WorkspaceConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return False
            row.status = "disconnected"
            row.credentials_encrypted = None
            row.watch_enabled = False
            if isinstance(row.metadata_, dict) and "access" in row.metadata_:
                row.metadata_ = {k: v for k, v in row.metadata_.items() if k != "access"}
            row.updated_at = datetime.utcnow()
            return True

    def create_sync_run(
        self,
        connection: WorkspaceConnection,
        *,
        trigger: str,
        mode: str,
    ) -> UUID:
        with get_db_session() as db:
            run = WorkspaceSyncRun(
                connection_id=connection.id,
                organization_id=connection.organization_id,
                trigger=trigger,
                mode=mode,
                status="running",
                cursor_before=dict(connection.sync_cursor or {}),
            )
            db.add(run)
            db.flush()
            return run.id

    def finish_sync_run(
        self,
        run_id: UUID,
        *,
        status: str,
        events_ingested: int,
        cursor_after: dict,
        error_message: Optional[str] = None,
    ) -> None:
        with get_db_session() as db:
            run = db.query(WorkspaceSyncRun).filter(WorkspaceSyncRun.id == run_id).first()
            if not run:
                return
            run.status = status
            run.events_ingested = events_ingested
            run.cursor_after = cursor_after
            run.error_message = error_message
            run.finished_at = datetime.utcnow()

            conn = (
                db.query(WorkspaceConnection)
                .filter(WorkspaceConnection.id == run.connection_id)
                .first()
            )
            if conn and conn.status != "disconnected":
                conn.sync_cursor = cursor_after
                conn.last_sync_at = datetime.utcnow()
                conn.last_sync_status = status
                conn.last_sync_error = error_message
                conn.status = "connected" if status in ("success", "partial") else "error"

    def upsert_ingest_event(
        self,
        *,
        organization_id: UUID,
        connection_id: UUID,
        sync_run_id: Optional[UUID],
        event,
    ) -> bool:
        """Returns True if inserted or changed, False if unchanged (O(1) unique constraint)."""
        with get_db_session() as db:
            exists = (
                db.query(WorkspaceIngestEvent)
                .filter(
                    WorkspaceIngestEvent.connection_id == connection_id,
                    WorkspaceIngestEvent.provider == event.provider,
                    WorkspaceIngestEvent.external_id == event.external_id,
                )
                .first()
            )
            if exists:
                if not event_changed(exists, event):
                    return False
                exists.sync_run_id = sync_run_id
                exists.occurred_at = event.occurred_at
                exists.snippet = event.snippet
                exists.payload = event.payload
                return True
            db.add(
                WorkspaceIngestEvent(
                    organization_id=organization_id,
                    connection_id=connection_id,
                    sync_run_id=sync_run_id,
                    provider=event.provider,
                    external_id=event.external_id,
                    event_type=event.event_type,
                    occurred_at=event.occurred_at,
                    actor_email=event.actor_email,
                    snippet=event.snippet,
                    payload=event.payload,
                )
            )
            return True

    def list_recent_ingest_events(
        self,
        *,
        organization_id: UUID,
        connection_id: UUID,
        sync_run_id: Optional[UUID] = None,
        limit: int = 50,
    ) -> List[dict]:
        with get_db_session() as db:
            q = (
                db.query(WorkspaceIngestEvent)
                .filter(
                    WorkspaceIngestEvent.organization_id == organization_id,
                    WorkspaceIngestEvent.connection_id == connection_id,
                )
                .order_by(WorkspaceIngestEvent.created_at.desc())
            )
            if sync_run_id:
                q = q.filter(WorkspaceIngestEvent.sync_run_id == sync_run_id)
            rows = q.limit(limit).all()
            return [
                {
                    "id": str(r.id),
                    "provider": r.provider,
                    "external_id": r.external_id,
                    "event_type": r.event_type,
                    "occurred_at": r.occurred_at.isoformat() if r.occurred_at else None,
                    "actor_email": r.actor_email,
                    "snippet": r.snippet,
                    "payload": dict(r.payload or {}),
                }
                for r in rows
            ]

    def list_org_ingest_events(
        self,
        *,
        organization_id: UUID,
        providers: Optional[List[str]] = None,
        limit: int = 50,
    ) -> List[dict]:
        with get_db_session() as db:
            q = (
                db.query(WorkspaceIngestEvent)
                .filter(WorkspaceIngestEvent.organization_id == organization_id)
                .order_by(WorkspaceIngestEvent.created_at.desc())
            )
            if providers:
                q = q.filter(WorkspaceIngestEvent.provider.in_(providers))
            rows = q.limit(limit).all()
            return [
                {
                    "id": str(r.id),
                    "provider": r.provider,
                    "external_id": r.external_id,
                    "event_type": r.event_type,
                    "occurred_at": r.occurred_at.isoformat() if r.occurred_at else None,
                    "actor_email": r.actor_email,
                    "snippet": r.snippet,
                    "payload": dict(r.payload or {}),
                }
                for r in rows
            ]

    def upsert_agent_memory(
        self,
        *,
        organization_id: UUID,
        memory_kind: str,
        memory_key: str,
        content: dict,
        profile_id: Optional[UUID] = None,
    ) -> None:
        with get_db_session() as db:
            row = (
                db.query(AgentMemoryEntry)
                .filter(
                    AgentMemoryEntry.organization_id == organization_id,
                    AgentMemoryEntry.profile_id == profile_id,
                    AgentMemoryEntry.memory_kind == memory_kind,
                    AgentMemoryEntry.memory_key == memory_key,
                )
                .first()
            )
            if row:
                row.content = content
                row.updated_at = datetime.utcnow()
            else:
                db.add(
                    AgentMemoryEntry(
                        organization_id=organization_id,
                        profile_id=profile_id,
                        memory_kind=memory_kind,
                        memory_key=memory_key,
                        content=content,
                    )
                )

    async def list_mcp_tools(self, organization_id: UUID) -> List[McpToolRegistryItem]:
        with get_db_session() as db:
            rows = (
                db.query(OrgMcpToolRegistry)
                .filter(OrgMcpToolRegistry.organization_id == organization_id)
                .all()
            )
            return [
                McpToolRegistryItem(
                    id=r.id,
                    tool_id=r.tool_id,
                    connector_provider=r.connector_provider,
                    mcp_server_id=r.mcp_server_id,
                    display_name=r.display_name,
                    description=r.description,
                    enabled=r.enabled,
                    visibility_roles=list(r.visibility_roles or []),
                )
                for r in rows
            ]

    async def update_mcp_tool(
        self,
        organization_id: UUID,
        tool_id: str,
        *,
        enabled: Optional[bool] = None,
        visibility_roles: Optional[List[str]] = None,
    ) -> Optional[McpToolRegistryItem]:
        with get_db_session() as db:
            row = (
                db.query(OrgMcpToolRegistry)
                .filter(
                    OrgMcpToolRegistry.organization_id == organization_id,
                    OrgMcpToolRegistry.tool_id == tool_id,
                )
                .first()
            )
            if not row:
                return None
            if enabled is not None:
                row.enabled = enabled
            if visibility_roles is not None:
                row.visibility_roles = visibility_roles
            db.flush()
            db.refresh(row)
            return McpToolRegistryItem(
                id=row.id,
                tool_id=row.tool_id,
                connector_provider=row.connector_provider,
                mcp_server_id=row.mcp_server_id,
                display_name=row.display_name,
                description=row.description,
                enabled=row.enabled,
                visibility_roles=list(row.visibility_roles or []),
            )

    def get_latest_sync_run(
        self,
        organization_id: UUID,
        connection_id: UUID,
    ) -> Optional[dict]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceSyncRun)
                .filter(
                    WorkspaceSyncRun.organization_id == organization_id,
                    WorkspaceSyncRun.connection_id == connection_id,
                )
                .order_by(WorkspaceSyncRun.started_at.desc())
                .first()
            )
            if not row:
                return None
            return {
                "id": row.id,
                "connection_id": row.connection_id,
                "status": row.status,
                "mode": row.mode,
                "trigger": row.trigger,
                "events_ingested": row.events_ingested,
                "started_at": row.started_at,
                "finished_at": row.finished_at,
                "error_message": row.error_message,
            }
