from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class PersonaOut(BaseModel):
    id: str
    source: str
    name: str
    job_title: str
    company: str
    gender: Optional[str] = None
    disc_type: Optional[str] = None
    tone: str = ""
    concern: str = ""
    call_type: Optional[str] = None
    difficulty: str = "medium"
    situation: str
    goal: str = ""
    opening_line: str = ""
    objections: list[str] = Field(default_factory=list)
    voice_id: Optional[str] = None
    voice_label: str = ""
    portrait_url: str = ""
    custom: bool = False
    bot_id: Optional[str] = None


class PersonaListOut(BaseModel):
    personas: list[PersonaOut]
    counts: dict[str, int]


class PersonaCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    job_title: str = Field(..., min_length=2, max_length=120)
    company: str = Field(..., min_length=1, max_length=120)
    gender: Literal["male", "female"]
    call_type: str = Field(..., min_length=2, max_length=32)
    tone: str = Field(default="", max_length=300)
    situation: str = Field(..., min_length=10, max_length=3000)
    goal: str = Field(default="", max_length=500)
    opening_line: str = Field(default="", max_length=400)
    objections: list[str] = Field(default_factory=list, max_length=8)
    disc_type: Literal["D", "I", "S", "C"] = "C"
    voice_id: str = ""


class PersonaCallOut(BaseModel):
    id: str
    started_at: Optional[str] = None
    duration_seconds: Optional[int] = None
    score: Optional[float] = None
    status: str
    persona_name: str


class VoiceStatusOut(BaseModel):
    provider: str
    configured: bool
    detail: str


class MaterializeOut(BaseModel):
    bot_id: str
