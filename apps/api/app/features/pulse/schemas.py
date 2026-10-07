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


class NewsItemOut(BaseModel):
    """One market, company, or store item, shaped like a Drop author line + text."""

    id: UUID
    kind: str
    lens: str
    lens_label: str
    subject: str
    headline: str
    summary: str
    category_label: Optional[str] = None
    source_name: Optional[str] = None
    source_url: Optional[str] = None
    at: datetime
    drop_count: int = 0


class NewsSourceOut(BaseModel):
    name: str
    url: Optional[str] = None


class NewsExplainOut(BaseModel):
    """The item told as a long post. generated is False when the model was not reachable."""

    id: UUID
    kind: str
    headline: str
    post: list[str]
    key_points: list[str] = []
    why_it_matters: str = ""
    talking_point: str = ""
    sources: list[NewsSourceOut] = []
    generated: bool = False


class NewsPageOut(BaseModel):
    lens: str
    configured: bool
    subject: str = ""
    items: list[NewsItemOut]
    next_cursor: Optional[str] = None
    has_more: bool = False
