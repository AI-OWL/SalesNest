"""
Team Invitations - Pydantic Schemas
"""

from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

# --- Request Schemas ---


class SendInvitationsRequest(BaseModel):
    emails: list[EmailStr] = Field(..., max_length=50)
    role: Literal["salesrep", "rep", "admin"] = "salesrep"
    hatch_required: bool = False


class CreateInviteLinkRequest(BaseModel):
    role: Literal["salesrep", "rep", "admin"] = "salesrep"
    max_uses: Optional[int] = None
    expires_in_days: Optional[int] = None
    hatch_required: bool = False


class PersonalSetupRequest(BaseModel):
    personal_goals: list[str] = Field(default_factory=list)
    focus_areas: list[str] = Field(default_factory=list)
    desired_outcomes: list[str] = Field(default_factory=list)


# --- Response Schemas ---


class InvitationResponse(BaseModel):
    id: UUID
    email: str
    role: str
    status: str
    invite_type: str
    hatch_required: bool
    created_at: datetime
    expires_at: datetime
    accepted_at: Optional[datetime] = None
    inviter_name: Optional[str] = None

    class Config:
        from_attributes = True


class InviteLinkResponse(BaseModel):
    id: UUID
    token: str
    url: str
    role: str
    max_uses: Optional[int] = None
    use_count: int
    hatch_required: bool
    active: bool
    created_at: datetime
    expires_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class InvitationListResponse(BaseModel):
    invitations: list[InvitationResponse]
    invite_links: list[InviteLinkResponse]
    total_invitations: int
    total_pending: int
    total_accepted: int


class ValidateTokenResponse(BaseModel):
    valid: bool
    type: Optional[str] = None
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    role: Optional[str] = None
    email: Optional[str] = None
    hatch_required: Optional[bool] = None
    inviter_name: Optional[str] = None
    error: Optional[str] = None


class AcceptInvitationResponse(BaseModel):
    success: bool
    profile_id: Optional[UUID] = None
    organization_id: Optional[UUID] = None
    role: Optional[str] = None
    requires_personal_setup: bool = False
    requires_hatch: bool = False
    message: str = ""


class PaywallCheckResponse(BaseModel):
    requires_payment: bool
    current_plan: str
    subscription_status: str
    team_member_count: int
    team_member_limit: int
    message: str = ""


class SendInvitationsResponse(BaseModel):
    sent: list[str]
    failed: list[dict]
    total_sent: int
    requires_payment: bool = False
    # When False, RESEND_API_KEY is unset — invites are stored but transactional email is not sent.
    email_provider_configured: bool = True


class PersonalSetupResponse(BaseModel):
    success: bool
    profile_id: Optional[UUID] = None
    setup_completed: bool = False


class RepWorkspaceIntegrationsCompleteResponse(BaseModel):
    success: bool
    completed: bool = False
