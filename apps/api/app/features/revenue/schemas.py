"""Request shapes and OpenAI output shapes for deals, coaching, review, whisper, hiring."""

from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

from app.features.admin_portal.schemas import (
    CallType,
    Difficulty,
    In,
    Language,
    Line,
    Name,
    PersonaConfig,
    Privacy,
    Score,
    SkillKey,
)
from app.features.integrations.schemas import CallExtras


def text(n: int, lo: int = 1):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=lo, max_length=n)]


Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        max_length=255,
        pattern=r"^[^@\s,;<>\"']+@[^@\s,;<>\"']+\.[^@\s,;<>\"']+$",
    ),
]
Forecast = Literal["pipeline", "best_case", "commit", "closed", "omitted"]
DealStatus = Literal["open", "won", "lost"]
StakeholderRole = Literal[
    "champion", "economic_buyer", "decision_maker", "influencer", "blocker", "user", "unknown"
]
Sentiment = Annotated[int, Field(ge=-100, le=100)]
Money = Annotated[float, Field(ge=0, le=1e12, allow_inf_nan=False)]


# --- deals ---


class DealCreate(In):
    title: text(200)
    company_name: Optional[text(160, 0)] = None
    value: Optional[Money] = None
    currency: Annotated[str, StringConstraints(to_upper=True, pattern=r"^[A-Za-z]{3}$")] = "USD"
    stage: Optional[text(120, 0)] = None
    close_date: Optional[date] = None
    probability: Optional[Score] = None
    forecast_category: Optional[Forecast] = None
    next_step: Optional[text(500, 0)] = None
    owner_id: Optional[UUID] = None


class DealUpdate(In):
    title: Optional[text(200)] = None
    company_name: Optional[text(160, 0)] = None
    value: Optional[Money] = None
    stage: Optional[text(120, 0)] = None
    close_date: Optional[date] = None
    probability: Optional[Score] = None
    forecast_category: Optional[Forecast] = None
    next_step: Optional[text(500, 0)] = None
    status: Optional[DealStatus] = None
    owner_id: Optional[UUID] = None


class StakeholderIn(In):
    name: text(160)
    title: Optional[text(160, 0)] = None
    email: Optional[Email] = None
    role: StakeholderRole = "unknown"
    sentiment: Optional[Sentiment] = None


class TouchpointIn(In):
    kind: Literal["email", "meeting", "note"]
    direction: Optional[Literal["inbound", "outbound"]] = None
    subject: text(300)
    body: text(20000)
    occurred_at: Optional[datetime] = None


class LinkCallIn(In):
    call_id: UUID


class DealChatIn(In):
    message: text(4000)


# --- review queue ---

CrmField = Literal[
    "next_steps",
    "pain_points",
    "decision_maker",
    "budget",
    "close_date_risk",
    "close_date",
    "value",
]


class EmailPayload(In):
    to: list[Email] = Field(min_length=1, max_length=5)
    subject: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=200, pattern=r"^[^\r\n]+$"
        ),
    ]
    body: text(10000)


class FieldChange(In):
    field: CrmField
    value: text(1000)


class CrmPayload(In):
    fields: list[FieldChange] = Field(min_length=1, max_length=7)


class ForecastPayload(In):
    forecast_category: Forecast
    probability: Optional[Score] = None


class ReviewCreate(In):
    deal_id: UUID
    kind: Literal["email", "crm_field", "forecast"]
    title: text(200)
    proposed_payload: dict


class ApproveIn(In):
    proposed_payload: Optional[dict] = None  # the reviewer's edits


# --- coaching ---


class EvaluateIn(In):
    activity_id: UUID
    scorecard_id: Optional[UUID] = None


class RepBotIn(In):
    name: Name
    description: Optional[str] = Field(None, max_length=1000)
    call_type: Optional[CallType] = None
    difficulty: Difficulty = "medium"
    privacy_mode: Privacy = "private"
    language: Optional[Language] = None
    persona_config: PersonaConfig
    grounding_refs: list[str] = Field([], max_length=5)


class DemoPrepIn(In):
    screen_context: text(1000, 0) = ""
    multi_party: bool = True


class DrillIn(In):
    skill_id: SkillKey


# --- whisper ---


class WhisperStartIn(In):
    deal_id: Optional[UUID] = None


class WhisperLine(In):
    speaker: Literal["rep", "buyer"]
    text: text(2000)


class WhisperPromptIn(In):
    lines: list[WhisperLine] = Field(min_length=1, max_length=30)


class DispatchIn(In):
    collateral_id: UUID
    to: list[Email] = Field(min_length=1, max_length=5)
    message: text(2000, 0) = ""


class CollateralIn(In):
    title: text(160)
    description: text(600)
    url: Annotated[
        str,
        StringConstraints(strip_whitespace=True, max_length=2000, pattern=r"^https://[^\s<>\"']+$"),
    ]


# --- hiring ---


class AssessmentIn(In):
    title: text(160)
    candidate_name: text(160)
    candidate_email: Optional[Email] = None
    bot_id: UUID
    scorecard_id: Optional[UUID] = None
    max_turns: int = Field(12, ge=3, le=30)
    expires_in_days: int = Field(7, ge=1, le=30)


class TurnIn(In):
    message: text(2000)
    turn: int = Field(ge=0, le=60)  # transcript length the client last saw


# --- OpenAI output: every field required, as strict structured output expects ---


class Grade(BaseModel):
    index: int
    score: Optional[int]
    evidence: str
    rationale: str


class SkillGrade(BaseModel):
    skill: SkillKey
    score: Optional[int]
    evidence: str
    rationale: str
    drill_focus: str


class Evaluation(BaseModel):
    criteria: list[Grade]
    skills: list[SkillGrade]
    summary: str


class CallEvaluation(Evaluation, CallExtras):
    """Real calls also yield objections, moments, competitors, and CRM fields."""


# Same schema name as the plain evaluation, which it extends.
CallEvaluation.__name__ = "Evaluation"


class Cited(BaseModel):
    point: str
    touchpoint: int
    quote: str


class TouchSentiment(BaseModel):
    touchpoint: int
    sentiment: Optional[int]
    quotes: list[str]


class PersonSentiment(BaseModel):
    stakeholder: int
    sentiment: Optional[int]


class Proposal(BaseModel):
    kind: Literal["email", "crm_field", "forecast"]
    title: str
    field: Optional[CrmField]
    value: str
    forecast_category: Optional[Forecast]
    email_subject: str
    email_body: str
    recipients: list[int]
    touchpoint: int
    quote: str


class CoachShape(BaseModel):
    summary: str
    risks: list[Cited]
    strengths: list[Cited]
    next_steps: list[str]
    forecast_verdict: Literal["supported", "at_risk", "unsupported", "insufficient_evidence"]
    forecast_reasoning: str
    forecast_evidence: list[Cited]
    touchpoints: list[TouchSentiment]
    stakeholders: list[PersonSentiment]
    proposals: list[Proposal]


class ChatShape(BaseModel):
    answer: str
    sources: list[str]


class PrepShape(BaseModel):
    persona_name: str
    job_title: str
    situation: str
    goal: str
    tone: str
    objections: list[str]
    stakeholders: list[str]


class WhisperShape(BaseModel):
    kind: Literal["question", "objection", "next_step", "caution", "none"]
    prompt: str
    collateral: Optional[int]


class ReplyShape(BaseModel):
    reply: str
    ended: bool
