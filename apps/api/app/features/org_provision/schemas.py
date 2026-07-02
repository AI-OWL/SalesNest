"""Schemas for backend org-admin provisioning."""

from typing import Optional

from pydantic import BaseModel, EmailStr, Field


class ProvisionOrgAdminRequest(BaseModel):
    email: EmailStr
    org_name: str = Field(..., min_length=1, max_length=200)
    admin_name: Optional[str] = Field(
        default=None,
        max_length=120,
        description="Optional display name; derived from email when omitted",
    )


class ProvisionOrgAdminResponse(BaseModel):
    success: bool
    organization_id: str
    user_id: str
    email: str
    organization_name: str
    login_url: str
    email_sent: bool
    email_provider_configured: bool
    email_error: Optional[str] = None
    """Included when email was not sent (dev / Resend failure) so ops can hand off credentials."""
    temporary_password: Optional[str] = None
