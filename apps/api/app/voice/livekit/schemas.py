"""Pydantic schemas for LiveKit voice API."""

from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, Field


class LiveKitTokenResponse(BaseModel):
    session_id: str
    room_name: str
    livekit_url: str
    token: str
    persona_name: Optional[str] = None
    call_direction: Optional[str] = None
    training_case: Optional[str] = None
    defer_greeting: bool = False


class LiveKitCompleteRequest(BaseModel):
    transcript: list[dict[str, str]] = Field(default_factory=list)
    duration_sec: Optional[float] = None
    emotion_summary: Optional[dict[str, Any]] = None


class LiveKitCompleteResponse(BaseModel):
    ok: bool
    session_id: str
    summary: Optional[dict[str, Any]] = None


class LiveKitEmotionTurnRequest(BaseModel):
    user_text: str = Field(..., min_length=1, max_length=4000)
    recent_history: list[dict[str, str]] = Field(default_factory=list)
    buyer_text: Optional[str] = None


class LiveKitEmotionTurnResponse(BaseModel):
    ok: bool
    emotional_state: Optional[str] = None
    previous_state: Optional[str] = None
    direction: Optional[str] = None
    reason: Optional[str] = None
    signals: list[str] = Field(default_factory=list)
    turn_number: Optional[int] = None
    moment_events: list[dict[str, Any]] = Field(default_factory=list)
    instructions: Optional[str] = None
    assess_elapsed_ms: Optional[int] = None
    disc_type: Optional[str] = None
    emotion_ceiling: Optional[str] = None
    error: Optional[str] = None
