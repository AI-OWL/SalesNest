from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


class VoiceLeadSummary(BaseModel):
    captured: int
    verified: int
    calls_started: int
    calls_completed: int


class VoiceLeadDomainOption(BaseModel):
    id: str
    label: str


class VoiceLeadOut(BaseModel):
    id: str
    email: str
    phone_e164: str
    domain_id: str
    domain_label: str
    scenario_id: str
    scenario_label: str
    buyer_name: str
    status: str
    code_expired: bool
    email_delivered: bool
    sms_delivered: bool
    captured_at: Optional[str] = None
    email_verified_at: Optional[str] = None
    phone_verified_at: Optional[str] = None
    verified_at: Optional[str] = None
    call_started_at: Optional[str] = None
    call_ended_at: Optional[str] = None
    call_duration_seconds: Optional[int] = None
    last_code_sent_at: Optional[str] = None


class VoiceLeadListResponse(BaseModel):
    items: list[VoiceLeadOut]
    total: int
    page: int
    limit: int
    summary: VoiceLeadSummary
    domains: list[VoiceLeadDomainOption] = Field(default_factory=list)
