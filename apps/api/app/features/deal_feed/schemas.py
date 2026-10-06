"""Request and response shapes. dealership_id is never a client field."""

from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MediaIn(_Strict):
    type: Literal["image", "video"]
    url: str = Field(min_length=1, max_length=500)
    thumbnail_url: Optional[str] = None
    width: Optional[int] = Field(default=None, ge=1, le=8000)
    height: Optional[int] = Field(default=None, ge=1, le=8000)
    duration_sec: Optional[int] = Field(default=None, ge=0, le=600)


class CreateDropBody(_Strict):
    raw_text: str = Field(min_length=1, max_length=2000)
    drop_type: Literal["win", "lesson", "question", "recognition_share"]
    win_tag: Literal["closed_deal", "tough_save", "big_save", "milestone", "none"] = "none"
    linked_deal_id: Optional[UUID] = None
    media: List[MediaIn] = Field(default_factory=list)
    tagged_user_ids: List[UUID] = Field(default_factory=list, max_length=10)
    reply_audience: Literal["floor", "tracked", "managers"] = "floor"


class CreateReplyBody(_Strict):
    raw_text: str = Field(min_length=1, max_length=1000)
    parent_comment_id: Optional[UUID] = None
    tagged_user_ids: List[UUID] = Field(default_factory=list, max_length=10)


class ReactionBody(_Strict):
    reaction_type: Literal["fire", "clutch", "learned", "like", "save"]


class ShapeBody(_Strict):
    raw_text: str = Field(min_length=1, max_length=2000)


class ShapeOut(_Strict):
    text: str
    flagged: bool
    reason: str = ""


class BriefNote(_Strict):
    title: str
    detail: str


class FloorBriefOut(_Strict):
    company_name: str
    industry: str
    industry_notes: List[BriefNote]
    company_notes: List[BriefNote]


class RecognitionBody(_Strict):
    given_to: UUID
    reason_tag: Literal[
        "closed_deal",
        "tough_save",
        "big_save",
        "milestone",
        "peer_nominated",
        "mentorship",
    ]
    linked_deal_id: Optional[UUID] = None
    note: Optional[str] = Field(default=None, max_length=280)
    client_key: Optional[str] = Field(default=None, max_length=80)


class ModerateBody(_Strict):
    decision: Literal["approve", "reject"]
    reason: str = Field(min_length=3, max_length=280)


class VisibilityBody(_Strict):
    enabled: bool


class MediaOut(_Strict):
    type: str
    url: str
    thumbnail_url: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    duration_sec: Optional[int] = None
    approved: bool = False


class ReactionCountsOut(_Strict):
    fire: int = 0
    clutch: int = 0
    learned: int = 0
    like: int = 0


class DropOut(_Strict):
    id: UUID
    author_id: UUID
    author_name: str
    author_role: str = "Sales rep"
    author_xp: int = 0
    dealership_id: UUID
    dealership_name: str
    drop_type: str
    text: str
    media: List[MediaOut]
    win_tag: str
    win_tag_label: str
    reply_audience: str = "floor"
    safety_status: str
    reply_count: int
    reaction_counts: ReactionCountsOut
    my_reactions: List[str]
    can_delete: bool = False
    can_engage: bool = False
    created_at: datetime


class FeedPageOut(_Strict):
    drops: List[DropOut]
    next_cursor: Optional[str] = None
    can_write: bool
    writing_on: Optional[str] = None
    cross_dealership: bool
    needs_rooftop: bool


class ReplyOut(_Strict):
    id: UUID
    post_id: UUID
    parent_comment_id: Optional[UUID] = None
    author_id: UUID
    author_name: str
    author_role: str = "Sales rep"
    author_xp: int = 0
    text: str
    safety_status: str
    can_delete: bool = False
    created_at: datetime


class ThreadOut(_Strict):
    drop: DropOut
    replies: List[ReplyOut]
    can_write: bool


class ReplyPageOut(_Strict):
    replies: List[ReplyOut]
    next_cursor: Optional[str] = None


class LedgerEntryOut(_Strict):
    id: UUID
    delta: int
    source_type: str
    reason: str
    created_at: datetime


class CredOut(_Strict):
    user_id: UUID
    name: str
    total: int
    entries: List[LedgerEntryOut]
    tracking: bool
    can_track: bool
    can_give_cred: bool


class TeammateOut(_Strict):
    id: UUID
    name: str


class TeammateListOut(_Strict):
    teammates: List[TeammateOut]


class CredRulesOut(_Strict):
    points_by_reason: dict[str, int]
    reason_labels: dict[str, str]


class RecognitionOut(_Strict):
    id: UUID
    given_by: UUID
    given_by_name: str
    given_to: UUID
    given_to_name: str
    reason_tag: str
    reason_label: str
    cred_points: int
    created_at: datetime
    flagged_concentration: bool


class FavoritismOut(_Strict):
    given_by: UUID
    given_by_name: str
    recipient_names: List[str]
    share: float
    window_count: int


class RecognitionAuditOut(_Strict):
    rows: List[RecognitionOut]
    flags: List[FavoritismOut]


class QueueItemOut(_Strict):
    id: UUID
    target_type: Literal["drop", "reply"]
    author_name: str
    text: str
    safety_status: str
    flagged_at: Optional[datetime] = None
    waiting_minutes: Optional[int] = None
    dealership_name: str


class QueueOut(_Strict):
    items: List[QueueItemOut]


class UploadUrlOut(_Strict):
    upload_url: str
    media_url: str
    method: str
    max_video_seconds: int
    max_images: int


class VisibilityOut(_Strict):
    cross_dealership_visibility: bool
    can_configure: bool


class OkOut(_Strict):
    ok: bool = True
