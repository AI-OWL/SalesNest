"""
Admin DTOs — Request / response schemas for the admin API.
"""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field


class UserSummary(BaseModel):
    id: UUID
    email: Optional[str] = None
    full_name: Optional[str] = None
    role: str
    organization_id: Optional[UUID] = None
    onboarding_completed: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


class ChangeRoleRequest(BaseModel):
    user_id: UUID
    new_role: str = Field(..., pattern="^(owner|admin|manager|salesrep)$")


class RbacPermissionRow(BaseModel):
    role: str
    permission: str
    allowed: bool

    class Config:
        from_attributes = True
