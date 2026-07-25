"""Request/response schemas for the tenant-safe support agent."""

from __future__ import annotations

from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field


Priority = Literal["P0", "P1", "P2", "P3"]


class ChatMessageIn(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    conversation_id: Optional[UUID] = None
    """Optional: force ticket creation from this turn."""
    create_ticket: bool = False
    priority: Optional[Priority] = None
    ticket_summary: Optional[str] = Field(None, max_length=200)


class CitationOut(BaseModel):
    source: str
    title: str


class TicketOut(BaseModel):
    id: UUID
    priority: Priority
    summary: str
    jira_key: Optional[str] = None
    jira_url: Optional[str] = None
    slack_notified: bool = False


class ChatResponse(BaseModel):
    conversation_id: UUID
    reply: str
    intent: str
    citations: list[CitationOut] = Field(default_factory=list)
    suggested_actions: list[str] = Field(default_factory=list)
    ticket: Optional[TicketOut] = None
    meta: dict[str, Any] = Field(default_factory=dict)


class ConversationMessageOut(BaseModel):
    id: UUID
    role: str
    content: str
    created_at: str


class ConversationOut(BaseModel):
    id: UUID
    status: str
    messages: list[ConversationMessageOut]


class CreateTicketRequest(BaseModel):
    conversation_id: Optional[UUID] = None
    summary: str = Field(..., min_length=5, max_length=200)
    description: str = Field(..., min_length=10, max_length=8000)
    priority: Priority = "P2"
