"""
Admin DTOs
"""

from typing import Dict, List, Optional

from pydantic import BaseModel, Field


class AdminUserListItem(BaseModel):
    id: str
    email: Optional[str] = None
    full_name: Optional[str] = None
    role: str
    status: str
    onboarding_completed: bool = False


class AdminUserListResponse(BaseModel):
    users: List[AdminUserListItem]
    total: int
    limit: int
    offset: int


class UpdateUserRoleRequest(BaseModel):
    role: str = Field(..., description="New role for the user")


class CreateUserRequest(BaseModel):
    email: str = Field(..., description="User email")
    full_name: Optional[str] = Field(None, description="Full name")
    role: str = Field("salesrep", description="Role for the new user")
    invite: bool = Field(
        True,
        description=(
            "If true, invite user via email (no password required). "
            "If false, create user with password."
        ),
    )
    password: Optional[str] = Field(
        None,
        description="Optional password (required when invite=false)",
        min_length=8,
    )


class RolePermissions(BaseModel):
    role: str
    permission_keys: List[str]


class RBACMatrixResponse(BaseModel):
    roles: List[str]
    permissions: List[Dict[str, str]]  # { key, label, description }
    assignments: List[RolePermissions]


class RBACMatrixUpdateRequest(BaseModel):
    assignments: List[RolePermissions]
