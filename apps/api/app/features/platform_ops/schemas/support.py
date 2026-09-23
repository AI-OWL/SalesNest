from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

TicketSourceType = Literal[
    "user_ticket", "job_failure", "email_failure", "in_app_report", "audit_alert"
]
TicketStatus = Literal["open", "triaged", "in_progress", "waiting", "resolved", "closed"]
TicketPriority = Literal["low", "medium", "high", "urgent"]
TicketChannel = Literal["automation", "email", "in_app", "audit"]
TemplateCategory = Literal["onboarding", "incident", "general", "support"]
EmailDeliveryStatus = Literal[
    "queued", "sent", "delivered", "opened", "clicked", "bounced", "failed", "pending"
]


class TicketContextJobOut(BaseModel):
    id: str
    source: str
    status: str
    error: Optional[str] = None
    created_at: datetime


class TicketContextOut(BaseModel):
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    user_id: Optional[UUID] = None
    user_email: Optional[str] = None
    correlation_id: Optional[str] = None
    recent_jobs: List[TicketContextJobOut] = Field(default_factory=list)
    recent_errors: List[TicketContextJobOut] = Field(default_factory=list)


class SupportTicketOut(BaseModel):
    ticket_id: str
    source_type: TicketSourceType
    source_id: str
    subject: str
    description: str
    channel: TicketChannel
    status: TicketStatus
    priority: TicketPriority
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    user_id: Optional[UUID] = None
    user_email: Optional[str] = None
    correlation_id: Optional[str] = None
    owner_profile_id: Optional[UUID] = None
    owner_name: Optional[str] = None
    sla_due_at: Optional[datetime] = None
    sla_breached: bool = False
    first_response_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None


class SupportTicketDetailOut(SupportTicketOut):
    context: TicketContextOut = Field(default_factory=TicketContextOut)


class SupportTicketListResponse(BaseModel):
    items: List[SupportTicketOut]
    total: int
    page: int
    limit: int


class SupportOverviewOut(BaseModel):
    total_tickets: int = 0
    open_tickets: int = 0
    sla_breached: int = 0
    unassigned: int = 0
    by_channel: dict[str, int] = Field(default_factory=dict)
    by_priority: dict[str, int] = Field(default_factory=dict)
    avg_first_response_hours: Optional[float] = None


class TicketUpdateIn(BaseModel):
    status: Optional[TicketStatus] = None
    priority: Optional[TicketPriority] = None
    owner_profile_id: Optional[UUID] = None
    notes: Optional[str] = None


class TicketCreateIn(BaseModel):
    subject: str
    message: str
    reporter_email: str
    reporter_name: Optional[str] = None
    organization_id: Optional[UUID] = None
    user_id: Optional[UUID] = None
    priority: TicketPriority = "medium"
    metadata: dict = Field(default_factory=dict)


class TicketReplyIn(BaseModel):
    subject: str
    message: str


class TicketReplyOut(BaseModel):
    success: bool
    message: str
    preview_only: bool = False
    delivery_id: Optional[UUID] = None


class EmailTemplateOut(BaseModel):
    id: UUID
    name: str
    slug: str
    category: TemplateCategory
    subject: str
    body_html: str
    body_text: Optional[str] = None
    variables: List[str] = Field(default_factory=list)
    is_active: bool = True
    created_at: datetime
    updated_at: datetime


class EmailTemplateListResponse(BaseModel):
    items: List[EmailTemplateOut]
    total: int


class EmailTemplateCreateIn(BaseModel):
    name: str
    slug: str
    category: TemplateCategory = "general"
    subject: str
    body_html: str
    body_text: Optional[str] = None
    variables: List[str] = Field(default_factory=list)
    is_active: bool = True


class EmailTemplateUpdateIn(BaseModel):
    name: Optional[str] = None
    slug: Optional[str] = None
    category: Optional[TemplateCategory] = None
    subject: Optional[str] = None
    body_html: Optional[str] = None
    body_text: Optional[str] = None
    variables: Optional[List[str]] = None
    is_active: Optional[bool] = None


class EmailDeliveryOut(BaseModel):
    id: str
    source: Literal["campaign", "ops"]
    template_id: Optional[UUID] = None
    template_name: Optional[str] = None
    to_email: str
    subject: str
    status: EmailDeliveryStatus
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    provider_id: Optional[str] = None
    opened_at: Optional[datetime] = None
    bounced_at: Optional[datetime] = None
    failed_at: Optional[datetime] = None
    error_message: Optional[str] = None
    created_at: datetime


class EmailDeliveryListResponse(BaseModel):
    items: List[EmailDeliveryOut]
    total: int
    page: int
    limit: int
