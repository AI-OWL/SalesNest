"""Response shapes. Manager and owner models have no pace, pitch, or energy fields."""

from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RepCoachingResponse(_Strict):
    message: Optional[str] = None
    message_id: Optional[UUID] = None
    helpful: Optional[bool] = None
    pace_note: Optional[str] = None
    can_say_not_me: bool = False
    delivery_score: int = Field(ge=0, le=100)


class ManagerSessionResponse(_Strict):
    rep_name: str
    summary: Optional[str] = None
    tip_shown: Optional[str] = None
    flagged_events: List[str] = Field(default_factory=list)


class OwnerSessionResponse(_Strict):
    patterns: List[str] = Field(default_factory=list)


class ManagerPersonRow(_Strict):
    rep_id: UUID
    name: str
    summary: str


class TeamCoachingResponse(_Strict):
    audience: str
    patterns: List[str] = Field(default_factory=list)
    people: Optional[List[ManagerPersonRow]] = None


class HelpfulBody(_Strict):
    helpful: bool


class HelpfulResponse(_Strict):
    helpful: bool


class NotMeResponse(_Strict):
    recorded: bool
