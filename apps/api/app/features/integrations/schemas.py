"""Request shapes and structured AI outputs for /api/integrations."""

from __future__ import annotations

from typing import Annotated, Literal, Optional, get_args
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

from app.features.admin_portal.schemas import In, SkillKey

CrmField = Literal["pain_points", "decision_maker", "budget", "close_date_risk", "next_steps"]
CRM_FIELDS = dict(
    zip(
        get_args(CrmField),
        ("Pain points", "Decision maker", "Budget", "Close date risk", "Next steps"),
    )
)
CrmTarget = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z_][A-Za-z0-9_]{0,99}$")
]
Channel = Annotated[str, StringConstraints(pattern=r"^[CG][A-Z0-9]{5,20}$")]
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=400)]
Sharing = Literal["private", "source", "team", "workspace"]
Scope = Literal["read_only", "read_write"]


class ConnectIn(In):
    fields: dict[str, Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]] = (
        Field({}, max_length=6)
    )
    use_key: bool = False
    return_to: Literal["settings", "knowledge"] = "settings"


class DocPick(In):
    id: Short
    title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    sharing: Sharing = "private"


class ConfigUpdate(In):
    # CRM
    approval_mode: Optional[Literal["review", "auto"]] = None
    field_mapping: Optional[dict[CrmField, CrmTarget]] = None
    # Calendars
    calendars: Optional[list[Short]] = Field(None, max_length=10)
    briefs_enabled: Optional[bool] = None
    # Slack
    brief_delivery: Optional[Literal["dm", "channel"]] = None
    brief_channel_id: Optional[Channel] = None
    digest_channel_id: Optional[Channel] = None
    # Recorders
    scorecard_id: Optional[UUID] = None
    auto_drills: Optional[bool] = None
    min_duration_seconds: Optional[int] = Field(None, ge=0, le=3600)
    # Knowledge
    documents: Optional[list[DocPick]] = Field(None, max_length=25)


CONFIG_KEYS = {
    "crm": {"approval_mode", "field_mapping"},
    "calendar": {"calendars", "briefs_enabled"},
    "messaging": {"brief_delivery", "brief_channel_id", "digest_channel_id"},
    "recorder": {"scorecard_id", "auto_drills", "min_duration_seconds"},
    "api": {"scorecard_id", "auto_drills", "min_duration_seconds"},
    "knowledge": {"documents"},
    "lms": set(),
}
CLEARABLE = {"brief_channel_id", "digest_channel_id", "scorecard_id"}


class KeyCreate(In):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    scopes: Scope = "read_only"


class ConsentIn(In):
    request: str = Field(max_length=8000)
    approve: bool
    scopes: Scope = "read_only"


# --- OpenAI structured outputs ---


class MeetingBrief(BaseModel):
    summary: str
    deal_history: list[str]
    prior_misses: list[str]
    open_objections: list[str]
    hard_questions: list[str]
    rehearsal_scenario: str


class Objection(BaseModel):
    objection: str
    overcome: bool
    rep_response: str
    better_response: str


class Moment(BaseModel):
    type: Literal["win", "miss"]
    label: str
    quote: str
    coaching_note: str


class Extracted(BaseModel):
    field: CrmField
    value: str
    evidence: str


class CallExtras(BaseModel):
    """Mixed into the revenue evaluation for real calls. Defaults only serve lenient callers."""

    call_outcome: Literal["advanced", "stalled", "won", "lost", "unclear"] = "unclear"
    objections: list[Objection] = []
    moments: list[Moment] = []
    competitors: list[str] = []
    crm_fields: list[Extracted] = []
