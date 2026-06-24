"""Call capture domain contracts — provider IDs, auth methods, credentials."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

from app.workspace.contracts import ConnectorCredentials

CallCaptureProviderId = Literal[
    "google_meet",
    "zoom",
    "webex",
    "twilio_voice",
    "whatsapp",
]

AuthMethod = Literal["oauth2", "provision", "webhook"]


class CallCaptureProviderMeta(BaseModel):
    id: CallCaptureProviderId
    name: str
    description: str
    auth_method: AuthMethod
    tech_stack: str
    phase: Literal["live", "beta", "coming_soon"] = "beta"
    bot_provider: Optional[str] = "recall.ai"
    logo_key: str = ""


class CallCaptureConnectionV1(BaseModel):
    provider: CallCaptureProviderId
    status: str = "disconnected"
    connection_kind: AuthMethod = "oauth2"
    bot_status: str = "inactive"
    config: Dict[str, Any] = Field(default_factory=dict)
    last_call_at: Optional[datetime] = None
    last_error: Optional[str] = None


class BotJoinRequestV1(BaseModel):
    """Future: dispatch Recall bot to a calendar meeting."""

    provider: CallCaptureProviderId
    meeting_url: str
    title: Optional[str] = None
    scheduled_start: Optional[datetime] = None


class CaptureCredentials(ConnectorCredentials):
    """Alias — same encrypted token shape as workspace connectors."""

    provider: Optional[str] = None
