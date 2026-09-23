from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

NotificationStatus = Literal["unread", "read"]
NotificationSeverity = Literal["low", "medium", "high", "urgent"]
NotificationCategory = Literal[
    "job_failure",
    "integration",
    "email_failure",
    "support",
    "audit",
    "in_app_report",
    "onboarding_review",
]


class NotificationActionOut(BaseModel):
    id: str
    label: str
    type: Literal["redirect"] = "redirect"
    style: Literal["primary", "danger", "default"] = "primary"
    href: str


class NotificationOut(BaseModel):
    id: str
    title: str
    body: str
    status: NotificationStatus
    created_at: datetime
    category: NotificationCategory
    severity: NotificationSeverity
    href: Optional[str] = None
    actions: List[NotificationActionOut] = Field(default_factory=list)


class NotificationListResponse(BaseModel):
    items: List[NotificationOut]
    total: int
    unread_count: int


class MarkReadResponse(BaseModel):
    id: str
    status: NotificationStatus = "read"


class MarkAllReadResponse(BaseModel):
    marked_count: int
