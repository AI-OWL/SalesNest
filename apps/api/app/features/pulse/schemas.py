"""Pulse responses. Scope is not a field the client can send."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel


class PulseItemOut(BaseModel):
    id: UUID
    headline: str
    summary: str
    category: str
    category_label: str
    source_url: Optional[str] = None
    source_name: Optional[str] = None
    source_label: str
    at: datetime


class PulseListOut(BaseModel):
    configured: bool
    items: list[PulseItemOut]
