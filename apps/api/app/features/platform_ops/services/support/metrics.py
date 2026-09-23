from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from app.features.platform_ops.email_templates.onboarding_gap import (
    ONBOARDING_GAP_BODY_HTML,
    ONBOARDING_GAP_SUBJECT,
    ONBOARDING_GAP_VARIABLES,
)
from app.features.platform_ops.email_templates.welcome_onboarding import (
    WELCOME_ONBOARDING_BODY_HTML,
    WELCOME_ONBOARDING_BODY_TEXT,
    WELCOME_ONBOARDING_SUBJECT,
    WELCOME_ONBOARDING_VARIABLES,
)
from app.features.platform_ops.schemas.support import (
    EmailDeliveryOut,
    EmailTemplateOut,
    SupportOverviewOut,
    SupportTicketOut,
)

SLA_RESPONSE_HOURS = {
    "urgent": 4,
    "high": 8,
    "medium": 24,
    "low": 48,
}

OPEN_STATUSES = {"open", "triaged", "in_progress", "waiting"}


def _sla_due_at(row: Dict[str, Any]) -> Optional[datetime]:
    if row.get("sla_due_at"):
        return row["sla_due_at"]
    created = row.get("created_at")
    priority = row.get("priority") or row.get("default_priority") or "medium"
    if not created:
        return None
    hours = SLA_RESPONSE_HOURS.get(priority, 24)
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return created + timedelta(hours=hours)


def is_sla_breached(row: Dict[str, Any]) -> bool:
    status = row.get("status") or "open"
    if status not in OPEN_STATUSES:
        return False
    if row.get("first_response_at"):
        return False
    due = _sla_due_at(row)
    if not due:
        return False
    now = datetime.now(timezone.utc)
    return now > due


def build_ticket(row: Dict[str, Any]) -> SupportTicketOut:
    due = _sla_due_at(row)
    return SupportTicketOut(
        ticket_id=row["ticket_id"],
        source_type=row["source_type"],
        source_id=row["source_id"],
        subject=row["subject"],
        description=row["description"],
        channel=row["channel"],
        status=row["status"],
        priority=row["priority"],
        organization_id=row.get("organization_id"),
        organization_name=row.get("organization_name"),
        user_id=row.get("user_id"),
        user_email=row.get("user_email"),
        correlation_id=row.get("correlation_id"),
        owner_profile_id=row.get("owner_profile_id"),
        owner_name=(row.get("owner_name") or "").strip() or None,
        sla_due_at=due,
        sla_breached=is_sla_breached(row),
        first_response_at=row.get("first_response_at"),
        resolved_at=row.get("resolved_at"),
        notes=row.get("notes"),
        created_at=row["created_at"],
        updated_at=row.get("updated_at"),
    )


def build_overview(rows: List[Dict[str, Any]]) -> SupportOverviewOut:
    if not rows:
        return SupportOverviewOut()

    open_tickets = [r for r in rows if (r.get("status") or "open") in OPEN_STATUSES]
    breached = [r for r in open_tickets if is_sla_breached(r)]
    unassigned = [r for r in open_tickets if not r.get("owner_profile_id")]

    by_channel: dict[str, int] = {}
    by_priority: dict[str, int] = {}
    for row in open_tickets:
        ch = row.get("channel") or "unknown"
        by_channel[ch] = by_channel.get(ch, 0) + 1
        pr = row.get("priority") or "medium"
        by_priority[pr] = by_priority.get(pr, 0) + 1

    response_hours: List[float] = []
    for row in rows:
        if row.get("first_response_at") and row.get("created_at"):
            created = row["created_at"]
            responded = row["first_response_at"]
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            if responded.tzinfo is None:
                responded = responded.replace(tzinfo=timezone.utc)
            delta = (responded - created).total_seconds() / 3600
            response_hours.append(delta)

    avg_response = round(sum(response_hours) / len(response_hours), 1) if response_hours else None

    return SupportOverviewOut(
        total_tickets=len(rows),
        open_tickets=len(open_tickets),
        sla_breached=len(breached),
        unassigned=len(unassigned),
        by_channel=by_channel,
        by_priority=by_priority,
        avg_first_response_hours=avg_response,
    )


def _parse_variables(raw: Any) -> List[str]:
    if isinstance(raw, list):
        return [str(v) for v in raw]
    return []


def build_email_template(row: Dict[str, Any]) -> EmailTemplateOut:
    return EmailTemplateOut(
        id=row["id"],
        name=row["name"],
        slug=row["slug"],
        category=row["category"],
        subject=row["subject"],
        body_html=row["body_html"],
        body_text=row.get("body_text"),
        variables=_parse_variables(row.get("variables")),
        is_active=bool(row.get("is_active", True)),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def build_email_delivery(row: Dict[str, Any]) -> EmailDeliveryOut:
    return EmailDeliveryOut(
        id=row["id"],
        source=row["source"],
        template_id=row.get("template_id"),
        template_name=row.get("template_name"),
        to_email=row["to_email"],
        subject=row["subject"],
        status=row.get("computed_status") or row.get("status") or "pending",
        organization_id=row.get("organization_id"),
        organization_name=row.get("organization_name"),
        provider_id=row.get("provider_id"),
        opened_at=row.get("opened_at"),
        bounced_at=row.get("bounced_at"),
        failed_at=row.get("failed_at"),
        error_message=row.get("error_message"),
        created_at=row["created_at"],
    )


DEFAULT_TEMPLATES = [
    {
        "name": "Welcome onboarding",
        "slug": "welcome-onboarding",
        "category": "onboarding",
        "subject": WELCOME_ONBOARDING_SUBJECT,
        "body_html": WELCOME_ONBOARDING_BODY_HTML,
        "body_text": WELCOME_ONBOARDING_BODY_TEXT,
        "variables": WELCOME_ONBOARDING_VARIABLES,
    },
    {
        "name": "Onboarding gap follow-up",
        "slug": "onboarding-gap-follow-up",
        "category": "onboarding",
        "subject": ONBOARDING_GAP_SUBJECT,
        "body_html": ONBOARDING_GAP_BODY_HTML,
        "body_text": "Hi {{admin_name}}, we still need a few onboarding details for {{org_name}}.",
        "variables": ONBOARDING_GAP_VARIABLES,
    },
    {
        "name": "Incident notification",
        "slug": "incident-notification",
        "category": "incident",
        "subject": "Service update — {{incident_title}}",
        "body_html": "<p>We are investigating: {{incident_title}}</p><p>{{incident_summary}}</p>",
        "body_text": "We are investigating: {{incident_title}}",
        "variables": ["incident_title", "incident_summary"],
    },
    {
        "name": "Support follow-up",
        "slug": "support-follow-up",
        "category": "support",
        "subject": "Re: your support request #{{ticket_id}}",
        "body_html": "<p>Hi {{user_name}},</p><p>Following up on ticket #{{ticket_id}}.</p>",
        "body_text": "Following up on ticket #{{ticket_id}}.",
        "variables": ["user_name", "ticket_id"],
    },
]
