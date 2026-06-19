"""Call capture API DTOs."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.call_capture.contracts import CallCaptureProviderMeta


class OAuthURLResponse(BaseModel):
    url: str
    state: str


class OAuthCallbackRequest(BaseModel):
    code: str
    state: str


class CallCaptureConnectionResponse(BaseModel):
    id: UUID
    organization_id: UUID
    profile_id: UUID
    provider: str
    status: str
    connection_kind: str
    bot_status: str
    config: Dict[str, Any] = Field(default_factory=dict)
    last_call_at: Optional[datetime] = None
    last_error: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class CallCaptureConnectionListResponse(BaseModel):
    connections: List[CallCaptureConnectionResponse]


class CallCaptureProvidersResponse(BaseModel):
    providers: List[CallCaptureProviderMeta]


class CapturedCallResponse(BaseModel):
    id: UUID
    provider: str
    title: Optional[str] = None
    status: str
    transcript_status: str
    analysis_status: str
    admin_review_status: str
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    duration_seconds: Optional[int] = None
    meeting_url: Optional[str] = None


class CapturedCallListResponse(BaseModel):
    calls: List[CapturedCallResponse]


class ProvisionConnectionRequest(BaseModel):
    phone_number: Optional[str] = None
    twilio_phone_number: Optional[str] = None
    notes: Optional[str] = None


class UpdateConnectionSettingsRequest(BaseModel):
    auto_join_google_meet: Optional[bool] = None


class UpcomingCalendarMeetingItem(BaseModel):
    event_id: str
    title: str
    start_at: str
    end_at: str
    status: str
    meet_url: Optional[str] = None
    html_link: Optional[str] = None
    organizer_email: Optional[str] = None
    location: Optional[str] = None
    has_conflict: bool = False
    conflicting_event_ids: List[str] = Field(default_factory=list)


class UpcomingCalendarMeetingsResponse(BaseModel):
    connected: bool
    source: Optional[str] = None
    days: int
    synced_at: str
    meetings: List[UpcomingCalendarMeetingItem]
    message: Optional[str] = None
