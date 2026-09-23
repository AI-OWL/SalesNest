"""Schemas for platform ops people (roster + invitations)."""

from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class PendingInvitationOut(BaseModel):
    id: UUID
    email: str
    role: str
    status: str
    created_at: datetime
    expires_at: datetime


class TeamMemberOut(BaseModel):
    id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    role: str
    created_at: datetime
    last_login_at: Optional[datetime] = None
    onboarding_completed: bool = False
    invite_status: Optional[str] = None


class PeopleResponse(BaseModel):
    team_members: List[TeamMemberOut] = Field(default_factory=list)
    pending_invitations: List[PendingInvitationOut] = Field(default_factory=list)
    member_count: int = 0
    pending_count: int = 0


class InvitePersonRequest(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None
    role: str = Field(..., description="owner|admin|manager|salesrep|rep")
    send_email: bool = True


class InvitePersonResponse(BaseModel):
    invitation: PendingInvitationOut
    invite_url: str
    email_sent: bool
    temporary_password: Optional[str] = None


class BulkInvitePersonRow(BaseModel):
    email: EmailStr
    role: str = "salesrep"
    full_name: Optional[str] = None


class BulkInviteRequest(BaseModel):
    rows: List[BulkInvitePersonRow] = Field(default_factory=list)
    send_email: bool = True


class BulkInviteResultRow(BaseModel):
    email: str
    ok: bool
    error: Optional[str] = None


class BulkInviteResponse(BaseModel):
    results: List[BulkInviteResultRow] = Field(default_factory=list)
    succeeded: int = 0
    failed: int = 0


class UpdatePersonRoleRequest(BaseModel):
    role: str = Field(..., description="owner|admin|salesrep (manager→admin)")
