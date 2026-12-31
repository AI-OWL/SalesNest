"""Request and response shapes for /api/admin/connectors."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

from .schemas import In

AuthMode = Literal["personal", "workspace"]
Permission = Literal["allow", "ask", "block"]


class ToolOut(BaseModel):
    id: str
    name: str
    description: str
    default: Permission
    needs: Optional[str] = None
    importable: bool


class ConnectionOut(BaseModel):
    mode: AuthMode
    configured: bool
    permissions: dict[str, Permission]
    connected_by: Optional[str] = None
    imported: int = 0
    refreshed_at: Optional[datetime] = None
    error: Optional[str] = None
    synced: bool = False  # also feeds the older sync pipeline


class ConnectorOut(BaseModel):
    id: str
    name: str
    category: str
    description: str
    items: str
    oauth: bool
    key_hint: Optional[str] = None
    tools: list[ToolOut]
    connections: list[ConnectionOut]


class ConnectorsOut(BaseModel):
    can_manage_workspace: bool
    connectors: list[ConnectorOut]


class AccessIn(In):
    permissions: dict[str, Permission] = Field(max_length=20)


class ConnectIn(AccessIn):
    mode: AuthMode
    api_key: Optional[
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=8, max_length=2000)]
    ] = None


class ConnectOut(BaseModel):
    url: Optional[str] = None
    state: Optional[str] = None


class CallbackIn(In):
    code: str = Field(min_length=1, max_length=4000)
    state: str = Field(min_length=1, max_length=128)


class CallbackOut(BaseModel):
    mode: AuthMode


class ConnectorItemOut(BaseModel):
    id: str
    tool: str
    title: str
    at: Optional[str] = None
    url: Optional[str] = None
    imported: bool = False


class PickIn(In):
    tool: str = Field(max_length=40)
    id: str = Field(min_length=1, max_length=500)


class ImportIn(In):
    items: list[PickIn] = Field(min_length=1, max_length=20)


class ImportOut(BaseModel):
    imported: int
    failed: list[str]


class ToolCall(BaseModel):
    tool: str
    query: str


class ToolPlan(BaseModel):
    calls: list[ToolCall]


class ApprovalOut(BaseModel):
    message_id: Optional[UUID] = None
    tools: list[str] = []
