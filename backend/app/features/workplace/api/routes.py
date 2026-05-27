"""Workplace ingestion API routes."""

from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.responses import RedirectResponse

from app.config import settings
from app.features.auth import AuthContext, require_admin
from workplace_data import build_agent_context_pack
from workplace_data.core.providers import list_provider_ids

from app.features.workplace.dto import (
    IntelligenceResumeRequest,
    IntelligenceResumeResponse,
    MessageResponse,
    WorkplaceConnectionConfigUpdateRequest,
    WorkplaceConnectionListResponse,
    WorkplaceConnectionResponse,
    WorkplaceContextPackAgentResponse,
    WorkplaceDiscoveryResponse,
    WorkplaceEventListResponse,
    WorkplaceIngestionJobResponse,
    WorkplaceOAuthURLResponse,
    WorkplaceProvidersResponse,
    WorkplaceIntelligenceRunListResponse,
    WorkplaceIntelligenceRunResponse,
    WorkplaceSyncRequest,
)
from app.features.workplace.event_mapping import event_to_response
from app.features.workplace.persistence.data import WorkplaceData
from app.features.workplace.persistence.intelligence_data import WorkplaceIntelligenceData
from app.features.workplace.services.engine import WorkplaceEngine
from app.features.workplace.services.intelligence_mappers import intelligence_run_to_response
from app.features.workplace.services.intelligence_resume import resume_intelligence_thread
from app.features.workplace.services.post_connect import bootstrap_post_connect_sync
from app.features.workplace.sqs.ingestion_sqs import workplace_ingestion_sqs_enabled

router = APIRouter()
_engine = WorkplaceEngine()
_data = WorkplaceData()
_intel_data = WorkplaceIntelligenceData()


@router.get("/providers", response_model=WorkplaceProvidersResponse)
async def list_providers(auth: AuthContext = Depends(require_admin())):
    providers = await _engine.list_providers()
    return WorkplaceProvidersResponse(providers=providers)


def _integrations_redirect(provider: str, *, connected: bool = True, error: Optional[str] = None) -> str:
    base = settings.FRONTEND_URL.rstrip("/")
    params = f"workplace={provider}"
    if connected:
        params += "&workplace_connected=1"
    if error:
        params += f"&workplace_error={error}"
    return f"{base}/settings/integrations?{params}"


@router.get("/connect/{provider}/url", response_model=WorkplaceOAuthURLResponse)
async def get_connect_url(provider: str, auth: AuthContext = Depends(require_admin())):
    if provider not in list_provider_ids():
        raise HTTPException(status_code=404, detail=f"Unknown provider: {provider}")
    try:
        payload = await _engine.get_oauth_url(
            provider=provider,
            organization_id=auth.org_id,
            user_id=auth.user_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return WorkplaceOAuthURLResponse(url=payload["url"], state=payload["state"])


@router.get("/connect/slack/url", response_model=WorkplaceOAuthURLResponse)
async def get_slack_connect_url(auth: AuthContext = Depends(require_admin())):
    return await get_connect_url("slack", auth)


@router.get("/oauth/callback/{provider}")
async def oauth_callback(
    provider: str,
    background_tasks: BackgroundTasks,
    code: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    error: Optional[str] = Query(default=None),
):
    if provider not in list_provider_ids():
        raise HTTPException(status_code=404, detail=f"Unknown provider: {provider}")
    if error:
        return RedirectResponse(url=_integrations_redirect(provider, connected=False, error=error))
    if not code or not state:
        raise HTTPException(status_code=400, detail="Missing code/state in OAuth callback")
    try:
        result = await _engine.handle_oauth_callback(provider=provider, state=state, code=code)
        conn = result["connection"]
        background_tasks.add_task(
            bootstrap_post_connect_sync,
            _engine,
            organization_id=result["organization_id"],
            connection_id=conn.id,
            user_id=result["user_id"],
            provider=provider,
        )
    except ValueError as exc:
        return RedirectResponse(url=_integrations_redirect(provider, connected=False, error=str(exc)[:200]))
    return RedirectResponse(url=_integrations_redirect(provider, connected=True))


@router.get("/oauth/callback/slack")
async def slack_oauth_callback(
    code: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    error: Optional[str] = Query(default=None),
):
    return await oauth_callback("slack", code=code, state=state, error=error)


@router.get("/connections", response_model=WorkplaceConnectionListResponse)
async def list_connections(auth: AuthContext = Depends(require_admin())):
    rows = await _engine.list_connections(auth.org_id)
    return WorkplaceConnectionListResponse(
        connections=[
            WorkplaceConnectionResponse(
                id=r.id,
                organization_id=r.organization_id,
                provider=r.provider,
                status=r.status,
                scopes=list(r.scopes or []),
                config_json=dict(r.config_json or {}),
                cursor_json=dict(r.cursor_json or {}),
                last_sync_at=r.last_sync_at,
                last_error=r.last_error,
                created_at=r.created_at,
                updated_at=r.updated_at,
            )
            for r in rows
        ]
    )


@router.patch("/connections/{connection_id}/config", response_model=WorkplaceConnectionResponse)
async def update_connection_config(
    connection_id: UUID,
    body: WorkplaceConnectionConfigUpdateRequest,
    auth: AuthContext = Depends(require_admin()),
):
    row = await _engine.update_connection_config(
        organization_id=auth.org_id,
        connection_id=connection_id,
        allowlisted_channels=body.allowlisted_channels,
        allowlisted_labels=body.allowlisted_labels,
        allowlisted_mail_folders=body.allowlisted_mail_folders,
        allowlisted_team_channels=body.allowlisted_team_channels,
        sync_frequency_minutes=body.sync_frequency_minutes,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Connection not found")
    return WorkplaceConnectionResponse(
        id=row.id,
        organization_id=row.organization_id,
        provider=row.provider,
        status=row.status,
        scopes=list(row.scopes or []),
        config_json=dict(row.config_json or {}),
        cursor_json=dict(row.cursor_json or {}),
        last_sync_at=row.last_sync_at,
        last_error=row.last_error,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.delete("/connections/{provider}", response_model=MessageResponse)
async def disconnect(
    provider: str,
    auth: AuthContext = Depends(require_admin()),
):
    ok = await _engine.disconnect(organization_id=auth.org_id, provider=provider)
    if not ok:
        raise HTTPException(status_code=404, detail="Connection not found")
    return MessageResponse(message=f"{provider} disconnected successfully")


@router.get("/connections/{connection_id}/discovery", response_model=WorkplaceDiscoveryResponse)
async def discover_allowlist(
    connection_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    try:
        provider, items = await _engine.discover_allowlist_targets(
            organization_id=auth.org_id,
            connection_id=connection_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return WorkplaceDiscoveryResponse(provider=provider, items=items)


@router.post("/connections/{connection_id}/sync", response_model=WorkplaceIngestionJobResponse)
async def run_sync(
    connection_id: UUID,
    body: WorkplaceSyncRequest,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
):
    conn = await _data.get_connection_by_id(connection_id, auth.org_id)
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    try:
        job = await _engine.create_sync_job(
            organization_id=auth.org_id,
            connection_id=connection_id,
            initiated_by_id=auth.user_id,
            mode=body.mode,
            days=body.days,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if not workplace_ingestion_sqs_enabled():
        background_tasks.add_task(
            _engine.run_sync_job,
            job_id=job.id,
            organization_id=auth.org_id,
        )
        job = await _data.get_ingestion_job(job_id=job.id, organization_id=auth.org_id) or job

    return WorkplaceIngestionJobResponse(
        id=job.id,
        organization_id=job.organization_id,
        connection_id=job.connection_id,
        status=job.status,
        mode=job.mode,
        window_start=job.window_start,
        window_end=job.window_end,
        events_created=job.events_created,
        events_updated=job.events_updated,
        retries_count=job.retries_count,
        error_detail=job.error_detail,
        intelligence_job_enqueued=job.intelligence_job_enqueued,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )


@router.get("/ingestion-jobs/{job_id}", response_model=WorkplaceIngestionJobResponse)
async def get_ingestion_job(
    job_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    row = await _data.get_ingestion_job(job_id=job_id, organization_id=auth.org_id)
    if not row:
        raise HTTPException(status_code=404, detail="Job not found")
    return WorkplaceIngestionJobResponse(
        id=row.id,
        organization_id=row.organization_id,
        connection_id=row.connection_id,
        status=row.status,
        mode=row.mode,
        window_start=row.window_start,
        window_end=row.window_end,
        events_created=row.events_created,
        events_updated=row.events_updated,
        retries_count=row.retries_count,
        error_detail=row.error_detail,
        intelligence_job_enqueued=row.intelligence_job_enqueued,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


@router.get("/events", response_model=WorkplaceEventListResponse)
async def list_events(
    window_start: Optional[datetime] = Query(default=None),
    window_end: Optional[datetime] = Query(default=None),
    channel_id: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None, description="Search redacted message text"),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    include_raw_body: bool = Query(default=False),
    auth: AuthContext = Depends(require_admin()),
):
    rows, total = await _data.list_events(
        organization_id=auth.org_id,
        window_start=window_start,
        window_end=window_end,
        channel_id=channel_id,
        search=q,
        offset=offset,
        limit=limit,
    )
    return WorkplaceEventListResponse(
        total=total,
        events=[event_to_response(r, include_raw_body=include_raw_body) for r in rows],
    )


@router.get("/events/thread/{thread_id}", response_model=WorkplaceEventListResponse)
async def get_thread_events(
    thread_id: str,
    include_raw_body: bool = Query(default=False),
    auth: AuthContext = Depends(require_admin()),
):
    rows = await _data.list_thread_events(organization_id=auth.org_id, thread_id=thread_id)
    return WorkplaceEventListResponse(
        total=len(rows),
        events=[event_to_response(r, include_raw_body=include_raw_body) for r in rows],
    )


@router.get("/intelligence-runs", response_model=WorkplaceIntelligenceRunListResponse)
async def list_intelligence_runs(
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    auth: AuthContext = Depends(require_admin()),
):
    rows, total = await _intel_data.list_runs(
        organization_id=auth.org_id,
        status=status,
        limit=limit,
        offset=offset,
    )
    return WorkplaceIntelligenceRunListResponse(
        total=total,
        runs=[intelligence_run_to_response(r) for r in rows],
    )


@router.get("/intelligence-runs/{run_id}", response_model=WorkplaceIntelligenceRunResponse)
async def get_intelligence_run(
    run_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    row = await _intel_data.get_run(run_id=run_id, organization_id=auth.org_id)
    if not row:
        raise HTTPException(status_code=404, detail="Intelligence run not found")
    return intelligence_run_to_response(row)


@router.get("/context-pack", response_model=WorkplaceContextPackAgentResponse)
async def get_context_pack(
    window_start: Optional[datetime] = Query(default=None),
    window_end: Optional[datetime] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    auth: AuthContext = Depends(require_admin()),
):
    rows, _ = await _data.list_events(
        organization_id=auth.org_id,
        window_start=window_start,
        window_end=window_end,
        channel_id=None,
        offset=0,
        limit=limit,
    )
    pack = build_agent_context_pack(
        organization_id=auth.org_id,
        rows=rows,
        window_start=window_start,
        window_end=window_end,
    )
    return WorkplaceContextPackAgentResponse(**pack)


@router.patch("/intelligence-runs/{thread_id}/resume", response_model=IntelligenceResumeResponse)
async def resume_intelligence_run(
    thread_id: str,
    body: IntelligenceResumeRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Resume a dehydrated LangGraph thread after admin HITL review."""
    try:
        result = await resume_intelligence_thread(
            organization_id=auth.org_id,
            thread_id=thread_id,
            admin_decision=body.admin_decision,
            modified_curriculum_drafts=body.modified_curriculum_drafts,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return IntelligenceResumeResponse(
        thread_id=thread_id,
        status=str(result.get("status") or "unknown"),
        final_state=result.get("final_state") or {},
    )

