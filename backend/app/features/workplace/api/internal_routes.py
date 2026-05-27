"""Internal workplace read APIs for MCP server and automation (service token)."""

from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from workplace_data import build_agent_context_pack

from app.features.workplace.dto import (
    WorkplaceConnectionListResponse,
    WorkplaceConnectionResponse,
    WorkplaceContextPackAgentResponse,
    WorkplaceEventListResponse,
    WorkplaceOrgContextResponse,
)
from app.features.workplace.event_mapping import event_to_response
from app.features.workplace.persistence.data import WorkplaceData
from app.features.workplace.service_auth import verify_workplace_service_token
from app.features.workplace.services.engine import WorkplaceEngine
from app.features.workplace.services.intelligence_context import build_org_intelligence_context
from app.features.workplace.sqs.ingestion_sqs import workplace_ingestion_sqs_enabled

router = APIRouter()
_data = WorkplaceData()
_engine = WorkplaceEngine()


@router.get("/connections", response_model=WorkplaceConnectionListResponse)
async def internal_list_connections(
    organization_id: UUID = Query(...),
    _: None = Depends(verify_workplace_service_token),
):
    rows = await _data.list_connections(organization_id)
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


@router.get("/events", response_model=WorkplaceEventListResponse)
async def internal_list_events(
    organization_id: UUID = Query(...),
    window_start: Optional[datetime] = Query(default=None),
    window_end: Optional[datetime] = Query(default=None),
    channel_id: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None, description="Search redacted message text"),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    include_raw_body: bool = Query(default=False),
    _: None = Depends(verify_workplace_service_token),
):
    rows, total = await _data.list_events(
        organization_id=organization_id,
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
async def internal_thread_events(
    thread_id: str,
    organization_id: UUID = Query(...),
    include_raw_body: bool = Query(default=False),
    _: None = Depends(verify_workplace_service_token),
):
    rows = await _data.list_thread_events(organization_id=organization_id, thread_id=thread_id)
    return WorkplaceEventListResponse(
        total=len(rows),
        events=[event_to_response(r, include_raw_body=include_raw_body) for r in rows],
    )


@router.get("/context-pack", response_model=WorkplaceContextPackAgentResponse)
async def internal_context_pack(
    organization_id: UUID = Query(...),
    org_id: Optional[UUID] = Query(default=None, description="Alias for organization_id"),
    window_start: Optional[datetime] = Query(default=None),
    window_end: Optional[datetime] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    _: None = Depends(verify_workplace_service_token),
):
    org = org_id or organization_id
    rows, _ = await _data.list_events(
        organization_id=org,
        window_start=window_start,
        window_end=window_end,
        channel_id=None,
        offset=0,
        limit=limit,
    )
    remaining = max(0, limit - len(rows))
    doc_chunks = []
    if remaining > 0:
        doc_chunks = await _data.list_document_chunks(
            organization_id=org,
            window_start=window_start,
            window_end=window_end,
            limit=remaining,
        )
    pack = build_agent_context_pack(
        organization_id=org,
        rows=[*rows, *doc_chunks],
        window_start=window_start,
        window_end=window_end,
    )
    return WorkplaceContextPackAgentResponse(**pack)


@router.get("/org-context", response_model=WorkplaceOrgContextResponse)
async def internal_org_context(
    organization_id: UUID = Query(...),
    _: None = Depends(verify_workplace_service_token),
):
    """Company DNA + coaching drill scores for Phase 2 orchestrator."""
    ctx = build_org_intelligence_context(organization_id)
    return WorkplaceOrgContextResponse(
        organization_id=organization_id,
        company_dna_summary=ctx.get("company_dna_summary") or "",
        coaching_insights=ctx.get("coaching_insights") or {},
    )


@router.get("/health")
async def internal_health(_: None = Depends(verify_workplace_service_token)):
    return {
        "status": "ok",
        "sqs_ingestion_enabled": workplace_ingestion_sqs_enabled(),
    }
