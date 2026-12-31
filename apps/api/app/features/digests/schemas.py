"""Contracts for /api/digests."""

from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.features.analytics_v2.timezone_util import validate_iana_timezone

Cadence = Literal["morning", "evening"]
Channel = Literal["in_app", "slack", "email"]
RoleScope = Literal["rep", "manager", "admin"]
Status = Literal["generating", "ready", "delivered", "failed"]


class In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ItemOut(BaseModel):
    source_type: str  # meeting | call | practice | drill | rep | deal | course | alert | review
    source_id: str
    occurred_at: Optional[datetime] = None
    title: str
    detail: Optional[str] = None
    href: Optional[str] = None
    score: Optional[int] = None
    action: Optional[str] = None  # written by the model, tied to this item


class SectionOut(BaseModel):
    key: str
    title: str
    headline: Optional[str] = None
    count: int  # all matching records; `items` holds the first few
    items: list[ItemOut]
    href: Optional[str] = None
    # Set when a section looks outside the digest window (upcoming meetings, open backlog).
    range_start: Optional[datetime] = None
    range_end: Optional[datetime] = None


class DeliveryOut(BaseModel):
    channel: Channel
    status: Literal["sent", "failed"]
    external_ref: Optional[str] = None
    error_message: Optional[str] = None
    sent_at: datetime


class DigestOut(BaseModel):
    id: UUID
    org_id: UUID
    user_id: Optional[UUID] = None
    role_scope: RoleScope
    cadence: Cadence
    digest_date: date
    window_start: datetime
    window_end: datetime
    status: Status
    metrics: dict[str, Optional[int]] = {}
    sections: list[SectionOut] = []
    model_used: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime
    delivered_at: Optional[datetime] = None
    deliveries: list[DeliveryOut] = []


class LatestDigestOut(BaseModel):
    digest: Optional[DigestOut] = None
    today: date  # in the schedule's timezone
    can_force: bool = False


class GenerateOut(BaseModel):
    digest: DigestOut
    created: bool  # False when an existing digest for this date was returned


class DigestGenerate(In):
    cadence: Cadence
    force: bool = False


class ScheduleUpdate(In):
    timezone: str = Field(max_length=64)
    run_hour: int = Field(ge=0, le=23)
    channels: list[Channel] = Field(min_length=1, max_length=3)
    slack_channel_id: Optional[
        Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[CG][A-Z0-9]{6,20}$")]
    ] = None
    enabled: bool

    @field_validator("timezone")
    @classmethod
    def _zone(cls, v: str) -> str:
        return validate_iana_timezone(v)

    @field_validator("channels")
    @classmethod
    def _unique(cls, v: list[str]) -> list[str]:
        return list(dict.fromkeys(v))


class ScheduleOut(BaseModel):
    id: UUID
    org_id: UUID
    user_id: Optional[UUID] = None
    role_scope: RoleScope
    cadence: Cadence
    timezone: str
    run_hour: int
    channels: list[Channel]
    slack_channel_id: Optional[str] = None
    enabled: bool
    updated_at: datetime


class ScheduleListOut(BaseModel):
    schedules: list[ScheduleOut]
    email_available: bool
    slack_available: bool
    # "channel" when the caller picks a Slack channel, "dm" when it goes to them directly.
    slack_target: Literal["channel", "webhook", "dm"]


class CronRunOut(BaseModel):
    due: int = 0
    generated: int = 0
    skipped: int = 0
    failed: int = 0
    remaining: int = 0  # left for the next call once this one's time budget ran out


# --- OpenAI output ---


class ActionShape(BaseModel):
    ref: str
    action: str


class SectionShape(BaseModel):
    key: str
    headline: str
    actions: list[ActionShape]


class SynthesisShape(BaseModel):
    sections: list[SectionShape]
