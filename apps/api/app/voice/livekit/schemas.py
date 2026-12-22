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
    situation: Optional[str] = None
    difficulty: Optional[str] = None
    customer_personality: Optional[str] = None
    customer_gender: Optional[str] = None
    customer_mood: Optional[str] = None
    call_scope: Optional[str] = None
    ambient_enabled: bool = True
    ambient_layers: list[str] = Field(default_factory=list)
    ringtone_enabled: bool = True
    call_setup: Optional[dict[str, Any]] = None
    setup_hash: Optional[str] = None
    defer_greeting: bool = False


class LiveKitVoiceSelectionRequest(BaseModel):
    selected_voice_id: str = Field(..., min_length=1, max_length=160)
    selected_voice_provider: str = Field(..., min_length=1, max_length=120)
    selected_voice_label: Optional[str] = Field(None, max_length=120)
    voice_seed: Optional[str] = Field(None, max_length=160)
    setup_hash: Optional[str] = Field(None, max_length=64)


class LiveKitVoiceSelectionResponse(BaseModel):
    ok: bool
    session_id: str


class LiveKitCompleteRequest(BaseModel):
    transcript: list[dict[str, Any]] = Field(default_factory=list)
    duration_sec: Optional[float] = None
    call_end_reason: Optional[str] = None
    call_end_message: Optional[str] = None
    selected_voice_id: Optional[str] = None
    selected_voice_provider: Optional[str] = None
    voice_seed: Optional[str] = None
    setup_hash: Optional[str] = None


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
