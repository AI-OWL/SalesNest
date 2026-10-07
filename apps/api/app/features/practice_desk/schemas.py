from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.features.open_house.schemas import BriefOut, FieldOut, ScenarioOut, ScoreOut

InputType = Literal["url", "text", "file_ref"]
FieldGroupHint = Literal["identity", "property", "area", "agent_notes"]


class SessionInputBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    raw_input: str = Field(default="", max_length=20_000)
    input_type: InputType
    attached_file_id: Optional[UUID] = None
    hinted_field_group: Optional[FieldGroupHint] = None

    @model_validator(mode="after")
    def _has_content(self) -> "SessionInputBody":
        if self.input_type == "file_ref":
            if self.attached_file_id is None:
                raise ValueError("Attach a file before sending.")
        elif not self.raw_input.strip():
            raise ValueError("Paste a link or describe the offer.")
        return self


class PatchSessionBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(default=None, max_length=120)
    folder_id: Optional[UUID] = None


class FolderBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=48)


class ShareBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: Literal["teammate", "assign"]
    target_ids: list[UUID] = Field(default_factory=list)
    due_at: Optional[datetime] = None


class AssignBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    group_id: UUID
    due_at: Optional[datetime] = None


class VoiceSessionBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    archetype: str
    mode: Literal["live_open_house", "historical_practice"] = "live_open_house"


class GroupBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80)
    member_ids: list[UUID] = Field(default_factory=list)


class GroupMembersBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    member_ids: list[UUID]


class NudgeOut(BaseModel):
    message: str
    pct: float
    action: str


class IngestStepOut(BaseModel):
    key: str
    label: str
    status: str
    detail: str = ""


class IngestStateOut(BaseModel):
    running: bool = False
    error: Optional[str] = None
    steps: list[IngestStepOut] = Field(default_factory=list)


class ListingSummaryOut(BaseModel):
    id: UUID
    address: str
    mls_id: Optional[str] = None
    status: str
    open_house_authorized: bool
    eligible: bool
    last_verified_at: Optional[datetime] = None
    verification_source: Optional[str] = None


class SessionOut(BaseModel):
    id: UUID
    title: str
    title_source: str
    domain_type: str
    status: str
    status_pill: str
    status_detail: Optional[str] = None
    folder_id: Optional[UUID] = None
    linked_domain_entity_id: Optional[UUID] = None
    owner_id: UUID
    owner_name: Optional[str] = None
    is_owner: bool
    created_at: datetime
    updated_at: datetime
    archived_at: Optional[datetime] = None


class FolderOut(BaseModel):
    id: UUID
    name: str
    created_at: datetime


class LibraryOut(BaseModel):
    sessions: list[SessionOut]
    shared: list[SessionOut]
    folders: list[FolderOut]


class MessageOut(BaseModel):
    id: UUID
    role: str
    stage: str
    content: dict
    created_at: datetime


class PermissionsOut(BaseModel):
    can_edit: bool
    can_assign: bool
    can_override: bool


class SessionDetailOut(BaseModel):
    session: SessionOut
    listing: Optional[ListingSummaryOut] = None
    ingest: IngestStateOut
    nudge: Optional[NudgeOut] = None
    messages: list[MessageOut]
    permissions: PermissionsOut
    verify_message: Optional[str] = None


class FactGroupOut(BaseModel):
    field_group: str
    label: str
    fields: list[FieldOut]


class SupportingNoteOut(BaseModel):
    field_key: str
    value: str
    source_detail: Optional[str] = None


class FactsOut(BaseModel):
    session_id: UUID
    listing_id: Optional[UUID] = None
    groups: list[FactGroupOut]
    supporting_notes: list[SupportingNoteOut]
    ingest: IngestStateOut
    nudge: Optional[NudgeOut] = None


class DeskVerifyOut(BaseModel):
    listing: ListingSummaryOut
    eligible: bool
    reason: str
    message: Optional[str] = None
    session_status: str
    status_pill: str


class BriefVersionOut(BaseModel):
    version: int
    status: str
    generated_at: datetime


class DeskBriefOut(BaseModel):
    brief: BriefOut
    versions: list[BriefVersionOut]


class ArchetypeOut(BaseModel):
    archetype: str
    label: str
    surface_concern: str
    respects_decline: bool


class DeskScenariosOut(BaseModel):
    archetypes: list[ArchetypeOut]
    scenarios: list[ScenarioOut]
    live_allowed: bool
    mode_message: Optional[str] = None


class HistoryItemOut(BaseModel):
    session_id: UUID
    started_at: datetime
    status: str
    archetype: Optional[str] = None
    mode: Optional[str] = None
    mode_label: Optional[str] = None
    overall_score: Optional[int] = None
    scores: dict[str, int] = Field(default_factory=dict)
    weakest_dimension: Optional[str] = None
    status_changed_during_session: bool = False


class HistoryOut(BaseModel):
    items: list[HistoryItemOut]


class DeskScoreOut(BaseModel):
    report: ScoreOut
    overall_score: int
    status_changed_during_session: bool
    status_note: Optional[str] = None


class ShareOut(BaseModel):
    mode: str
    link: Optional[str] = None
    shared_with: list[UUID] = Field(default_factory=list)
    assignment_id: Optional[UUID] = None


class RosterMemberOut(BaseModel):
    id: UUID
    name: str
    role: str


class GroupOut(BaseModel):
    id: UUID
    name: str
    member_ids: list[UUID]


class GroupListOut(BaseModel):
    groups: list[GroupOut]
    roster: list[RosterMemberOut]


class CompletionOut(BaseModel):
    rep_id: UUID
    rep_name: str
    status: str
    best_score: Optional[int] = None
    completed_at: Optional[datetime] = None
    rep_session_id: Optional[UUID] = None
    rep_session_archived: bool = False


class AssignmentOut(BaseModel):
    id: UUID
    session_id: UUID
    session_title: str
    group_id: UUID
    group_name: str
    assigned_by: UUID
    assigned_by_name: Optional[str] = None
    due_at: Optional[datetime] = None
    overdue: bool
    created_at: datetime
    listing: Optional[ListingSummaryOut] = None
    practice_mode_note: Optional[str] = None
    completions: list[CompletionOut]


class AssignmentListOut(BaseModel):
    managed: list[AssignmentOut]
    mine: list[CompletionOut]


class FileOut(BaseModel):
    id: UUID
    file_name: str
    chars: int
