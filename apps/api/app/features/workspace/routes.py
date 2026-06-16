"""
Workspace integration API — OAuth, connections, sync, webhooks, MCP tool registry.
"""

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request

from app.config import settings
from app.features.auth import AuthContext, require_org
from app.features.auth.routes import get_current_user
from app.features.company_dna.deps import require_manager
from app.features.crm.routes import get_organization_id

from .coaching_routes import router as coaching_alerts_router
from .dto import (
    ApiKeyConnectRequest,
    McpToolRegistryListResponse,
    OAuthCallbackRequest,
    OAuthURLResponse,
    RepWorkspaceConnectDraftResponse,
    RepWorkspaceConnectNotifyRequest,
    TeamConnectionStatusResponse,
    UpdateMcpToolRequest,
    UpdateWorkspaceConnectionRequest,
    WorkspaceConnectionListResponse,
    WorkspaceConnectionResponse,
    WorkspaceIngestEventItem,
    WorkspaceProvidersResponse,
    WorkspaceSyncResultResponse,
    WorkspaceSyncRunResponse,
)
from .engine import WorkspaceEngine
from .ingestion_service import WorkspaceIngestionService

logger = logging.getLogger(__name__)
router = APIRouter()

_engine: Optional[WorkspaceEngine] = None


def get_engine() -> WorkspaceEngine:
    global _engine
    if _engine is None:
        _engine = WorkspaceEngine()
    return _engine


@router.get("/providers", response_model=WorkspaceProvidersResponse)
async def list_providers(
    scope: Optional[str] = None,
    auth: AuthContext = Depends(require_org()),
):
    from app.features.auth.role_model import normalize_role

    rep_view = scope == "rep" or normalize_role(auth.role) == "salesrep"
    return await get_engine().list_providers(rep_view=rep_view)


@router.get("/connections", response_model=WorkspaceConnectionListResponse)
async def list_connections(auth: AuthContext = Depends(require_org())):
    return await get_engine().list_connections(
        auth.org_id,
        profile_id=auth.user_id,
        role=auth.role,
    )


@router.get("/connections/{provider}/oauth/url", response_model=OAuthURLResponse)
async def get_oauth_url(provider: str, auth: AuthContext = Depends(require_org())):
    org_id = auth.org_id
    engine = get_engine()
    try:
        if provider == "google_drive":
            from app.features.auth.oauth_gdrive import get_google_drive_oauth_url

            return await get_google_drive_oauth_url(engine, org_id)
        if provider == "slack":
            from app.features.auth.oauth_slack import get_slack_oauth_url

            return await get_slack_oauth_url(engine, org_id)
        redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/{provider}"
        return await engine.get_oauth_url(org_id, provider, redirect_uri)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/connections/{provider}/oauth/callback", response_model=WorkspaceConnectionResponse)
async def oauth_callback(
    provider: str,
    body: OAuthCallbackRequest,
    auth: AuthContext = Depends(require_org()),
):
    from app.workspace.connectors.base import ConnectorError

    engine = get_engine()
    try:
        if provider == "google_drive":
            from app.features.auth.oauth_gdrive import handle_google_drive_oauth_callback

            return await handle_google_drive_oauth_callback(
                engine, body, profile_id=auth.user_id, role=auth.role
            )
        if provider == "slack":
            from app.features.auth.oauth_slack import handle_slack_oauth_callback

            return await handle_slack_oauth_callback(
                engine, body, profile_id=auth.user_id, role=auth.role
            )
        redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/{provider}"
        return await engine.handle_oauth_callback(
            provider,
            body.code,
            body.state,
            redirect_uri,
            profile_id=auth.user_id,
            role=auth.role,
        )
    except ConnectorError as e:
        status = e.status_code if e.status_code and 400 <= e.status_code < 600 else 502
        raise HTTPException(status_code=status, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/connections/{provider}/connect", response_model=WorkspaceConnectionResponse)
async def connect_api_key(
    provider: str,
    body: ApiKeyConnectRequest,
    auth: AuthContext = Depends(require_org()),
):
    org_id = auth.org_id
    try:
        return await get_engine().handle_api_key_connect(org_id, provider, body.api_key)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/connections/{provider}", response_model=WorkspaceConnectionResponse)
async def update_connection(
    provider: str,
    body: UpdateWorkspaceConnectionRequest,
    auth: AuthContext = Depends(require_org()),
):
    org_id = auth.org_id
    result = await get_engine().update_connection(
        org_id,
        provider,
        watch_enabled=body.watch_enabled,
        sync_mode=body.sync_mode,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Connection not found")
    return result


@router.delete("/connections/{provider}")
async def disconnect(provider: str, auth: AuthContext = Depends(require_org())):
    org_id = auth.org_id
    ok = await get_engine().disconnect(
        org_id,
        provider,
        profile_id=auth.user_id,
        role=auth.role,
    )
    if not ok:
        raise HTTPException(status_code=404, detail="Connection not found")

    from app.features.auth.role_model import normalize_role

    if normalize_role(auth.role) == "salesrep":
        try:
            from app.database import get_db_session
            from app.features.workspace.notifications import notify_admins_rep_workspace_gap
            from app.models import Profile

            with get_db_session() as db:
                profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
                if profile:
                    notify_admins_rep_workspace_gap(
                        db,
                        organization_id=auth.org_id,
                        rep_profile=profile,
                        reason="disconnect",
                    )
        except Exception:
            logger.exception("Failed to notify admins after rep disconnect user=%s", auth.user_id)

    return {"ok": True}


@router.post("/connections/{provider}/sync")
async def manual_sync(
    provider: str,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_org()),
):
    org_id = auth.org_id
    engine = get_engine()
    row = engine.data.get_connection_row(org_id, provider)
    if not row:
        raise HTTPException(status_code=404, detail="Connection not found")

    async def _run():
        await engine.ingestion.run_pull_sync(row, trigger="manual")

    background_tasks.add_task(_run)
    return {"status": "started", "provider": provider}


@router.get("/connections/{provider}/sync/latest", response_model=WorkspaceSyncResultResponse)
async def latest_sync_result(provider: str, auth: AuthContext = Depends(require_org())):
    org_id = auth.org_id
    engine = get_engine()
    connection_id = engine.data.get_connection_id(org_id, provider)
    if not connection_id:
        raise HTTPException(status_code=404, detail="Connection not found")

    sync_run = engine.data.get_latest_sync_run(org_id, connection_id)
    if not sync_run:
        return WorkspaceSyncResultResponse(sync_run=None, events=[])

    raw_events = engine.data.list_recent_ingest_events(
        organization_id=org_id,
        connection_id=connection_id,
        sync_run_id=sync_run["id"],
        limit=25,
    )
    events = [
        WorkspaceIngestEventItem(
            id=e["id"],
            provider=e["provider"],
            event_type=e["event_type"],
            occurred_at=e.get("occurred_at"),
            actor_email=e.get("actor_email"),
            snippet=e.get("snippet"),
            channel_name=(e.get("payload") or {}).get("channel_name")
            or (e.get("payload") or {}).get("space_display_name"),
        )
        for e in raw_events
    ]
    return WorkspaceSyncResultResponse(
        sync_run=WorkspaceSyncRunResponse(
            id=sync_run["id"],
            connection_id=sync_run["connection_id"],
            status=sync_run["status"],
            mode=sync_run["mode"],
            trigger=sync_run["trigger"],
            events_ingested=sync_run["events_ingested"],
            started_at=sync_run["started_at"],
            finished_at=sync_run["finished_at"],
            error_message=sync_run["error_message"],
        ),
        events=events,
    )


@router.get("/connections/{provider}/diagnostics")
async def connection_diagnostics(provider: str, auth: AuthContext = Depends(require_org())):
    """Test stored OAuth token against the provider (Slack supported first)."""
    org_id = auth.org_id
    engine = get_engine()
    row = engine.data.get_connection_row(org_id, provider)
    if not row or row.status not in ("connected", "error"):
        raise HTTPException(status_code=404, detail="Connection not found")

    if provider != "slack":
        raise HTTPException(
            status_code=400, detail="Diagnostics only supported for slack currently"
        )

    from app.services.workspace_token_vault import WorkspaceTokenVault
    from app.workspace.connectors.base import ConnectorError
    from app.workspace.connectors.slack.oauth import slack_get_json

    vault = WorkspaceTokenVault(engine.data)
    credentials = await vault.load_fresh_credentials(row)
    token = credentials.access_token or ""
    token_kind = (
        "bot" if token.startswith("xoxb-") else "user" if token.startswith("xoxp-") else "unknown"
    )
    granted_scope = credentials.extra.get("granted_scope") or credentials.scopes
    result = {
        "provider": provider,
        "status": row.status,
        "token_kind": token_kind,
        "granted_scope": granted_scope,
        "last_sync_error": row.last_sync_error,
        "checks": {},
    }

    for label, method, params in (
        ("auth_test", "auth.test", None),
        ("list_public_channels", "conversations.list", {"limit": 1, "types": "public_channel"}),
        (
            "list_private_channels",
            "conversations.list",
            {"limit": 1, "types": "private_channel"},
        ),
    ):
        try:
            data = await slack_get_json(credentials, method, params=params)
            result["checks"][label] = {
                "ok": True,
                "summary": data.get("team") or data.get("url") or "ok",
            }
        except ConnectorError as exc:
            result["checks"][label] = {"ok": False, "error": str(exc)}

    result["ok"] = all(c.get("ok") for c in result["checks"].values())
    return result


@router.post("/webhooks/{provider}")
async def provider_webhook(provider: str, request: Request, background_tasks: BackgroundTasks):
    """Backward-compatible webhook path — delegates to ``features.webhooks``."""
    from app.features.webhooks.router import provider_webhook as _dispatch

    return await _dispatch(provider, request, background_tasks)


@router.get("/mcp-tools", response_model=McpToolRegistryListResponse)
async def list_mcp_tools(user=Depends(require_manager())):
    org_id = get_organization_id(user)
    tools = await get_engine().data.list_mcp_tools(org_id)
    return McpToolRegistryListResponse(tools=tools)


@router.patch("/mcp-tools/{tool_id}")
async def update_mcp_tool(
    tool_id: str,
    body: UpdateMcpToolRequest,
    user=Depends(require_manager()),
):
    org_id = get_organization_id(user)
    result = await get_engine().data.update_mcp_tool(
        org_id,
        tool_id,
        enabled=body.enabled,
        visibility_roles=body.visibility_roles,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Tool not found")
    return result


router.include_router(coaching_alerts_router)


@router.get("/team-connection-status", response_model=TeamConnectionStatusResponse)
async def team_connection_status(auth: AuthContext = Depends(require_manager())):
    """Admin view: which reps have connected the workspace tools the team uses."""
    from app.database import get_db_session

    from .team_status import build_team_connection_status

    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    with get_db_session() as db:
        payload = build_team_connection_status(db, auth.org_id)
    return TeamConnectionStatusResponse(**payload)


def _load_rep_connect_reminder_context(db, auth: AuthContext, profile_id: UUID):
    """Validate rep + missing tools for workspace connection reminders."""
    from app.features.invitations.service import normalize_invite_role
    from app.models import Profile

    from .team_status import rep_missing_required_providers

    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    rep = db.query(Profile).filter(Profile.id == profile_id).first()
    if not rep or rep.organization_id != auth.org_id:
        raise HTTPException(status_code=404, detail="Team member not found")
    if normalize_invite_role(rep.role) != "salesrep":
        raise HTTPException(
            status_code=400, detail="Only sales reps receive workspace connection reminders"
        )

    missing = rep_missing_required_providers(db, rep.id, auth.org_id)
    if not missing:
        raise HTTPException(
            status_code=400, detail="This rep has already connected all required workspace tools"
        )

    rep_display_name = (rep.full_name or rep.email or "rep").strip()
    rep_email = (rep.email or "").strip()

    admin = db.query(Profile).filter(Profile.id == auth.user_id).first()
    admin_name = (admin.full_name or admin.email or "Your admin").strip() if admin else "Your admin"

    return rep, missing, rep_display_name, rep_email, admin_name


@router.get(
    "/notify-rep-connect/{profile_id}/draft", response_model=RepWorkspaceConnectDraftResponse
)
async def get_rep_connect_reminder_draft(
    profile_id: UUID,
    auth: AuthContext = Depends(require_manager()),
):
    """Preview the inbox reminder that would be sent to a sales rep."""
    from app.database import get_db_session

    from .notifications import build_rep_workspace_connect_draft

    with get_db_session() as db:
        rep, missing, rep_display_name, rep_email, admin_name = _load_rep_connect_reminder_context(
            db, auth, profile_id
        )
        draft = build_rep_workspace_connect_draft(admin_name=admin_name, missing_providers=missing)

    return RepWorkspaceConnectDraftResponse(
        profile_id=str(profile_id),
        rep_name=rep_display_name,
        rep_email=rep_email,
        missing_providers=missing,
        missing_provider_labels=draft["missing_provider_labels"],
        title=draft["title"],
        body=draft["body"],
        action_url=draft["action_url"],
        action_label=draft["action_label"],
    )


@router.post("/notify-rep-connect/{profile_id}")
async def notify_rep_connect_workspace(
    profile_id: UUID,
    payload: Optional[RepWorkspaceConnectNotifyRequest] = None,
    auth: AuthContext = Depends(require_manager()),
):
    """Send an inbox reminder asking a sales rep to connect required workspace tools."""
    from app.database import get_db_session

    from .notifications import notify_rep_workspace_connect

    req = payload or RepWorkspaceConnectNotifyRequest()
    rep_display_name = "rep"
    missing = []

    with get_db_session() as db:
        rep, missing, rep_display_name, _rep_email, admin_name = _load_rep_connect_reminder_context(
            db, auth, profile_id
        )

        ok = notify_rep_workspace_connect(
            db,
            organization_id=auth.org_id,
            rep_profile=rep,
            missing_providers=missing,
            admin_name=admin_name,
            title=req.title,
            body=req.body,
        )
        if not ok:
            raise HTTPException(status_code=400, detail="Could not send reminder")

    return {
        "ok": True,
        "message": f"Reminder sent to {rep_display_name}",
        "missing_providers": missing,
    }
