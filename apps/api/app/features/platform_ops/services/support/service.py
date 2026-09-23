from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional
from uuid import NAMESPACE_DNS, UUID, uuid5

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.support import (
    EmailDeliveryListResponse,
    EmailTemplateCreateIn,
    EmailTemplateListResponse,
    EmailTemplateOut,
    EmailTemplateUpdateIn,
    SupportOverviewOut,
    SupportTicketDetailOut,
    SupportTicketListResponse,
    TicketContextJobOut,
    TicketContextOut,
    TicketCreateIn,
    TicketReplyIn,
    TicketReplyOut,
    TicketUpdateIn,
)
from app.features.platform_ops.services.support import metrics, repository

RESOLVED_STATUSES = {"resolved", "closed"}


async def list_tickets(
    db: AsyncSession,
    *,
    page: int = 1,
    limit: int = 20,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    channel: Optional[str] = None,
    source_type: Optional[str] = None,
    sla_breached_only: bool = False,
    unassigned_only: bool = False,
    search: Optional[str] = None,
) -> SupportTicketListResponse:
    rows, total = await repository.list_tickets(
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
    return SupportTicketListResponse(
        items=[metrics.build_ticket(row) for row in rows],
        total=total,
        page=page,
        limit=limit,
    )


async def create_ticket(
    db: AsyncSession,
    payload: TicketCreateIn,
) -> SupportTicketDetailOut:
    created = await repository.create_support_request(
        db,
        subject=payload.subject,
        message=payload.message,
        reporter_email=payload.reporter_email,
        reporter_name=payload.reporter_name,
        organization_id=str(payload.organization_id) if payload.organization_id else None,
        user_id=str(payload.user_id) if payload.user_id else None,
        priority=payload.priority,
        metadata=payload.metadata,
    )
    result = await get_ticket(db, created["source_type"], created["source_id"])
    if result is None:
        raise RuntimeError("Created ticket could not be loaded")
    return result


async def get_ticket(
    db: AsyncSession,
    source_type: str,
    source_id: str,
) -> Optional[SupportTicketDetailOut]:
    row = await repository.fetch_ticket_by_id(db, source_type, source_id)
    if not row:
        return None

    ticket = metrics.build_ticket(row)
    context = TicketContextOut(
        organization_id=ticket.organization_id,
        organization_name=ticket.organization_name,
        user_id=ticket.user_id,
        user_email=ticket.user_email,
        correlation_id=ticket.correlation_id,
    )

    if ticket.organization_id:
        org_id = str(ticket.organization_id)
        recent_jobs = await repository.fetch_recent_jobs_for_org(db, org_id)
        recent_errors = await repository.fetch_recent_errors_for_org(db, org_id)
        context.recent_jobs = [
            TicketContextJobOut(
                id=j["id"],
                source=j["source"],
                status=j["status"],
                error=j.get("error"),
                created_at=j["created_at"],
            )
            for j in recent_jobs
        ]
        context.recent_errors = [
            TicketContextJobOut(
                id=j["id"],
                source=j["source"],
                status=j["status"],
                error=j.get("error"),
                created_at=j["created_at"],
            )
            for j in recent_errors
        ]

    return SupportTicketDetailOut(**ticket.model_dump(), context=context)


def _parse_ticket_id(ticket_id: str) -> tuple[str, str]:
    if ":" not in ticket_id:
        raise ValueError("Invalid ticket id")
    source_type, source_id = ticket_id.split(":", 1)
    return source_type, source_id


async def update_ticket(
    db: AsyncSession,
    ticket_id: str,
    payload: TicketUpdateIn,
) -> Optional[SupportTicketDetailOut]:
    source_type, source_id = _parse_ticket_id(ticket_id)
    existing = await repository.fetch_ticket_by_id(db, source_type, source_id)
    if not existing:
        return None

    now = datetime.now(timezone.utc)
    first_response_at = existing.get("first_response_at")
    resolved_at = existing.get("resolved_at")

    if payload.status and payload.status not in RESOLVED_STATUSES and not first_response_at:
        first_response_at = now
    if payload.status in RESOLVED_STATUSES:
        resolved_at = now

    await repository.upsert_ticket_state(
        db,
        source_type=source_type,
        source_id=source_id,
        status=payload.status or existing.get("status"),
        priority=payload.priority or existing.get("priority"),
        owner_profile_id=str(payload.owner_profile_id) if payload.owner_profile_id else None,
        notes=payload.notes if payload.notes is not None else existing.get("notes"),
        first_response_at=first_response_at,
        resolved_at=resolved_at,
    )

    return await get_ticket(db, source_type, source_id)


async def reply_to_ticket(
    db: AsyncSession,
    ticket_id: str,
    payload: TicketReplyIn,
) -> Optional[TicketReplyOut]:
    source_type, source_id = _parse_ticket_id(ticket_id)
    ticket = await get_ticket(db, source_type, source_id)
    if not ticket:
        return None
    if not ticket.user_email:
        raise ValueError("Ticket does not have a user email to reply to")

    delivery_id = None
    try:
        from app.features.platform_ops.services.email import send_support_reply_email

        _, message, preview_only, provider_id = await send_support_reply_email(
            to_email=ticket.user_email,
            subject=payload.subject,
            message=payload.message,
        )
        delivery_id = await repository.insert_ops_email_delivery(
            db,
            to_email=ticket.user_email,
            subject=payload.subject,
            status="queued" if preview_only else "sent",
            provider_id=provider_id,
            organization_id=str(ticket.organization_id) if ticket.organization_id else None,
            metadata={
                "ticket_id": ticket.ticket_id,
                "source_type": ticket.source_type,
                "source_id": ticket.source_id,
                "reply_message": payload.message,
                "preview_only": preview_only,
            },
        )

        now = datetime.now(timezone.utc)
        await repository.upsert_ticket_state(
            db,
            source_type=source_type,
            source_id=source_id,
            status="waiting",
            priority=ticket.priority,
            notes=ticket.notes,
            first_response_at=ticket.first_response_at or now,
            resolved_at=ticket.resolved_at,
        )

        return TicketReplyOut(
            success=True,
            message=message,
            preview_only=preview_only,
            delivery_id=UUID(delivery_id) if delivery_id else None,
        )
    except Exception as exc:
        delivery_id = await repository.insert_ops_email_delivery(
            db,
            to_email=ticket.user_email,
            subject=payload.subject,
            status="failed",
            error_message=str(exc),
            organization_id=str(ticket.organization_id) if ticket.organization_id else None,
            metadata={
                "ticket_id": ticket.ticket_id,
                "source_type": ticket.source_type,
                "source_id": ticket.source_id,
            },
        )
        raise RuntimeError(f"Failed to send reply: {exc}") from exc


async def get_overview(db: AsyncSession) -> SupportOverviewOut:
    rows = await repository.fetch_overview_ticket_rows(db)
    return metrics.build_overview(rows)


async def list_email_templates(db: AsyncSession) -> EmailTemplateListResponse:
    rows = await repository.list_email_templates(db)
    if not rows:
        return EmailTemplateListResponse(
            items=[metrics.build_email_template(row) for row in _default_template_outs()],
            total=len(metrics.DEFAULT_TEMPLATES),
        )
    return EmailTemplateListResponse(
        items=[metrics.build_email_template(row) for row in rows],
        total=len(rows),
    )


def _default_template_id(slug: str) -> UUID:
    return uuid5(NAMESPACE_DNS, f"salesnest.ops.template.{slug}")


def _default_template_outs():
    now = datetime.now(timezone.utc)
    for template in metrics.DEFAULT_TEMPLATES:
        yield {
            **template,
            "id": _default_template_id(template["slug"]),
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        }


async def get_email_template(db: AsyncSession, template_id: str) -> Optional[EmailTemplateOut]:
    for template in metrics.DEFAULT_TEMPLATES:
        if str(_default_template_id(template["slug"])) == template_id:
            now = datetime.now(timezone.utc)
            return EmailTemplateOut(
                id=_default_template_id(template["slug"]),
                name=template["name"],
                slug=template["slug"],
                category=template["category"],
                subject=template["subject"],
                body_html=template["body_html"],
                body_text=template.get("body_text"),
                variables=template["variables"],
                is_active=True,
                created_at=now,
                updated_at=now,
            )

    row = await repository.fetch_email_template(db, template_id)
    return metrics.build_email_template(row) if row else None


async def create_email_template(
    db: AsyncSession,
    payload: EmailTemplateCreateIn,
) -> EmailTemplateOut:
    row = await repository.create_email_template(
        db,
        name=payload.name,
        slug=payload.slug,
        category=payload.category,
        subject=payload.subject,
        body_html=payload.body_html,
        body_text=payload.body_text,
        variables=payload.variables,
        is_active=payload.is_active,
    )
    return metrics.build_email_template(row)


def _default_template_by_id(template_id: str) -> Optional[dict]:
    for template in metrics.DEFAULT_TEMPLATES:
        if str(_default_template_id(template["slug"])) == template_id:
            return template
    return None


async def update_email_template(
    db: AsyncSession,
    template_id: str,
    payload: EmailTemplateUpdateIn,
) -> Optional[EmailTemplateOut]:
    fields = payload.model_dump(exclude_unset=True)

    # Built-in defaults are not persisted; materialize them on first edit so
    # the change is saved rather than silently lost.
    default = _default_template_by_id(template_id)
    if default is not None:
        row = await repository.create_email_template(
            db,
            name=fields.get("name", default["name"]),
            slug=fields.get("slug", default["slug"]),
            category=fields.get("category", default["category"]),
            subject=fields.get("subject", default["subject"]),
            body_html=fields.get("body_html", default["body_html"]),
            body_text=fields.get("body_text", default.get("body_text")),
            variables=fields.get("variables", default["variables"]),
            is_active=fields.get("is_active", True),
        )
        return metrics.build_email_template(row)

    row = await repository.update_email_template(db, template_id, fields)
    return metrics.build_email_template(row) if row else None


async def delete_email_template(db: AsyncSession, template_id: str) -> bool:
    return await repository.delete_email_template(db, template_id)


async def list_email_deliveries(
    db: AsyncSession,
    *,
    page: int = 1,
    limit: int = 20,
    status: Optional[str] = None,
    search: Optional[str] = None,
) -> EmailDeliveryListResponse:
    rows, total = await repository.list_email_deliveries(
        db,
        page=page,
        limit=limit,
        status=status,
        search=search,
    )
    return EmailDeliveryListResponse(
        items=[metrics.build_email_delivery(row) for row in rows],
        total=total,
        page=page,
        limit=limit,
    )
