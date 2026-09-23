from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.support import (
    EmailDeliveryListResponse,
    EmailTemplateCreateIn,
    EmailTemplateListResponse,
    EmailTemplateOut,
    EmailTemplateUpdateIn,
    SupportOverviewOut,
    SupportTicketDetailOut,
    SupportTicketListResponse,
    TicketCreateIn,
    TicketReplyIn,
    TicketReplyOut,
    TicketUpdateIn,
)
from app.features.platform_ops.services.support import service

router = APIRouter(prefix="/support")


@router.get("/overview", response_model=SupportOverviewOut)
async def support_overview_endpoint(
    db: AsyncSession = Depends(get_db),
) -> SupportOverviewOut:
    return await service.get_overview(db)


@router.get("/tickets", response_model=SupportTicketListResponse)
async def list_tickets_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    source_type: Optional[str] = Query(None),
    sla_breached_only: bool = Query(False),
    unassigned_only: bool = Query(False),
    search: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> SupportTicketListResponse:
    return await service.list_tickets(
        db,
        page=page,
        limit=limit,
        status=status,
        priority=priority,
        channel=channel,
        source_type=source_type,
        sla_breached_only=sla_breached_only,
        unassigned_only=unassigned_only,
        search=search,
    )


@router.post("/tickets", response_model=SupportTicketDetailOut, status_code=201)
async def create_ticket_endpoint(
    payload: TicketCreateIn,
    db: AsyncSession = Depends(get_db),
) -> SupportTicketDetailOut:
    return await service.create_ticket(db, payload)


@router.get("/tickets/{source_type}/{source_id}", response_model=SupportTicketDetailOut)
async def get_ticket_endpoint(
    source_type: str,
    source_id: str,
    db: AsyncSession = Depends(get_db),
) -> SupportTicketDetailOut:
    result = await service.get_ticket(db, source_type, source_id)
    if not result:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return result


@router.get("/ticket-detail", response_model=SupportTicketDetailOut)
async def get_ticket_detail_endpoint(
    source_type: str = Query(...),
    source_id: str = Query(...),
    db: AsyncSession = Depends(get_db),
) -> SupportTicketDetailOut:
    result = await service.get_ticket(db, source_type, source_id)
    if not result:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return result


@router.patch("/tickets/{ticket_id}", response_model=SupportTicketDetailOut)
async def update_ticket_endpoint(
    ticket_id: str,
    payload: TicketUpdateIn,
    db: AsyncSession = Depends(get_db),
) -> SupportTicketDetailOut:
    try:
        result = await service.update_ticket(db, ticket_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not result:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return result


@router.post("/tickets/{ticket_id}/reply", response_model=TicketReplyOut)
async def reply_to_ticket_endpoint(
    ticket_id: str,
    payload: TicketReplyIn,
    db: AsyncSession = Depends(get_db),
) -> TicketReplyOut:
    try:
        result = await service.reply_to_ticket(db, ticket_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    if not result:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return result


@router.get("/email-templates", response_model=EmailTemplateListResponse)
async def list_email_templates_endpoint(
    db: AsyncSession = Depends(get_db),
) -> EmailTemplateListResponse:
    return await service.list_email_templates(db)


@router.post("/email-templates", response_model=EmailTemplateOut, status_code=201)
async def create_email_template_endpoint(
    payload: EmailTemplateCreateIn,
    db: AsyncSession = Depends(get_db),
) -> EmailTemplateOut:
    try:
        return await service.create_email_template(db, payload)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.patch("/email-templates/{template_id}", response_model=EmailTemplateOut)
async def update_email_template_endpoint(
    template_id: UUID,
    payload: EmailTemplateUpdateIn,
    db: AsyncSession = Depends(get_db),
) -> EmailTemplateOut:
    result = await service.update_email_template(db, str(template_id), payload)
    if not result:
        raise HTTPException(status_code=404, detail="Template not found")
    return result


@router.delete("/email-templates/{template_id}", status_code=204, response_class=Response)
async def delete_email_template_endpoint(
    template_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> Response:
    deleted = await service.delete_email_template(db, str(template_id))
    if not deleted:
        raise HTTPException(status_code=404, detail="Template not found")
    return Response(status_code=204)


@router.get("/email-deliveries", response_model=EmailDeliveryListResponse)
async def list_email_deliveries_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> EmailDeliveryListResponse:
    return await service.list_email_deliveries(
        db,
        page=page,
        limit=limit,
        status=status,
        search=search,
    )
