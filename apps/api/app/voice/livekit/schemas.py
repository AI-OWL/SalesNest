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
    scenario_title: Optional[str] = None
    ambient_setting: Optional[str] = None
    defer_greeting: bool = False


class LiveKitCompleteRequest(BaseModel):
    transcript: list[dict[str, Any]] = Field(default_factory=list)
    duration_sec: Optional[float] = None


class LiveKitCompleteResponse(BaseModel):
    ok: bool
    session_id: str
    summary: Optional[dict[str, Any]] = None


class PracticeCoachHintRequest(BaseModel):
    rep_line: str = ""
    turn_index: int = 0
    transcript: list[dict[str, Any]] = Field(default_factory=list)


class PracticeCoachHintResponse(BaseModel):
    hint: Optional[str] = None
    turn_index: int = 0
