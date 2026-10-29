"""Request and response shapes.

dealership_id appears on one write body only (CreateDropBody), as a *choice* among dealers the
session already has. The service rejects anything outside user_tenant_roles with a 403.
"""

from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .algorithms import (
    MAX_CAPTION_CHARS,
    MAX_ENTITY_TAGS,
    MAX_FOLLOW_ENTITY_CHARS,
    MAX_MEDIA,
    MAX_REPLY_CHARS,
    MAX_REPORT_REASON_CHARS,
    MAX_SHARE_QUOTE_CHARS,
    MAX_TEXT_CHARS,
    MIN_REPORT_REASON_CHARS,
)


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MediaIn(_Strict):
    type: Literal["image", "video"]
    url: str = Field(min_length=1, max_length=500)
    caption: Optional[str] = Field(default=None, max_length=MAX_CAPTION_CHARS)
    width: Optional[int] = Field(default=None, ge=1, le=8000)
    height: Optional[int] = Field(default=None, ge=1, le=8000)
    duration_sec: Optional[int] = Field(default=None, ge=0, le=600)


class EntityTagIn(_Strict):
    entity_type: Literal["company", "domain"]
    entity_id: str = Field(min_length=1, max_length=MAX_FOLLOW_ENTITY_CHARS)


class EntityTagOut(_Strict):
    entity_type: str
    entity_id: str


class MentionOut(_Strict):
    """A real, validated mention. Any other "@word" in the text is plain text."""

    user_id: UUID
    handle: str


class NewsRefIn(_Strict):
    """A market, company, or store news item the Drop is about. Visibility is checked on the server."""

    kind: Literal["market", "company", "store"]
    id: UUID


class NewsCardOut(_Strict):
    """What the item said when it was shared. The source can retire it; the Drop keeps this copy."""

    kind: str
    id: UUID
    lens: str
    lens_label: str
    subject: str
    headline: str
    summary: str = ""
    category_label: Optional[str] = None
    source_name: Optional[str] = None
    source_url: Optional[str] = None
    at: Optional[datetime] = None


class CreateDropBody(_Strict):
    raw_text: str = Field(min_length=1, max_length=MAX_TEXT_CHARS)
    drop_type: Literal["win", "lesson", "question", "recognition_share"]
    dealership_id: Optional[UUID] = None
    win_tag: Literal["closed_deal", "tough_save", "big_save", "milestone", "none"] = "none"
    linked_deal_id: Optional[UUID] = None
    media: List[MediaIn] = Field(default_factory=list, max_length=MAX_MEDIA)
    tagged_user_ids: List[UUID] = Field(default_factory=list, max_length=10)
    entity_tags: List[EntityTagIn] = Field(default_factory=list, max_length=MAX_ENTITY_TAGS)
    reply_audience: Literal["floor", "tracked", "managers"] = "floor"
    news_ref: Optional[NewsRefIn] = None

    @field_validator("raw_text")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Write the Drop first.")
        return value


class CreateReplyBody(_Strict):
    raw_text: str = Field(min_length=1, max_length=MAX_REPLY_CHARS)
    parent_comment_id: Optional[UUID] = None
    tagged_user_ids: List[UUID] = Field(default_factory=list, max_length=10)


class FollowBody(_Strict):
    entity_type: Literal["user", "company", "domain"]
    entity_id: str = Field(min_length=1, max_length=MAX_FOLLOW_ENTITY_CHARS)


class FollowOut(_Strict):
    entity_type: str
    entity_id: str
    created_at: datetime


class FollowListOut(_Strict):
    follows: List[FollowOut]


class LikeBody(_Strict):
    likeable_type: Literal["post", "comment"]
    likeable_id: UUID


class LikeOut(_Strict):
    likeable_type: str
    likeable_id: UUID
    liked: bool
    like_count: int


class ShareBody(_Strict):
    post_id: UUID
    quote_comment: Optional[str] = Field(default=None, max_length=MAX_SHARE_QUOTE_CHARS)


class ShareQuoteBody(_Strict):
    quote_comment: Optional[str] = Field(default=None, max_length=MAX_SHARE_QUOTE_CHARS)


class ShareOut(_Strict):
    post_id: UUID
    sharer_id: UUID
    quote_comment: Optional[str] = None
    share_count: int
    created_at: datetime
    updated_at: datetime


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
    caption: Optional[str] = None
    order_index: int = 0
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
    share_count: int = 0
    shared_by_me: bool = False
    my_share_quote: Optional[str] = None
    entity_tags: List[EntityTagOut] = Field(default_factory=list)
    mentions: List[MentionOut] = Field(default_factory=list)
    news: Optional[NewsCardOut] = None
    can_delete: bool = False
    can_engage: bool = False
    created_at: datetime


class DealerOut(_Strict):
    id: UUID
    name: str


class FeedPageOut(_Strict):
    drops: List[DropOut]
    next_cursor: Optional[str] = None
    has_more: bool = False
    can_write: bool
    writing_on: Optional[str] = None
    cross_dealership: bool
    needs_assignment: bool
    dealers: List[DealerOut]


class SearchOut(_Strict):
    query: str
    drops: List[DropOut]


class TrendOut(_Strict):
    entity_type: str
    entity_id: str
    mention_count: int


class TopicOut(_Strict):
    hashtag: str
    mention_count: int


class TrendsOut(_Strict):
    hours: int
    trends: List[TrendOut]
    topics: List[TopicOut] = Field(default_factory=list)


class ReplyOut(_Strict):
    """A removed Reply keeps its place in the Thread but carries no author or text."""

    id: UUID
    post_id: UUID
    parent_comment_id: Optional[UUID] = None
    author_id: Optional[UUID] = None
    author_name: str
    author_role: str = "Sales rep"
    author_xp: int = 0
    text: str
    safety_status: str
    is_deleted: bool = False
    like_count: int = 0
    liked_by_me: bool = False
    mentions: List[MentionOut] = Field(default_factory=list)
    can_delete: bool = False
    created_at: datetime


class ThreadOut(_Strict):
    drop: DropOut
    replies: List[ReplyOut]
    can_write: bool
    cross_dealership: bool = False


class SharedDropOut(_Strict):
    share: ShareOut
    drop: DropOut


class SharedDropListOut(_Strict):
    items: List[SharedDropOut]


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
    handle: Optional[str] = None


class TeammateListOut(_Strict):
    teammates: List[TeammateOut]


class SuggestedPersonOut(TeammateOut):
    recent_drops: int


class SuggestedPeopleOut(_Strict):
    people: List[SuggestedPersonOut]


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
    max_media: int


class VisibilityOut(_Strict):
    cross_dealership_visibility: bool
    can_configure: bool


class OkOut(_Strict):
    ok: bool = True


class NotificationOut(_Strict):
    id: UUID
    notif_type: Literal["like", "comment", "reply", "share", "mention", "follow"]
    target_type: Literal["post", "comment", "user"]
    target_id: UUID
    post_id: Optional[UUID] = None
    actor_id: UUID
    actor_name: str
    title: str
    link: str
    is_read: bool
    created_at: datetime


class NotificationListOut(_Strict):
    notifications: List[NotificationOut]
    unread_count: int


class UnreadCountOut(_Strict):
    count: int


class HubOut(_Strict):
    """A view over Drops the viewer can already read. Never a second visibility rule."""

    entity_type: Literal["company", "domain", "hashtag"]
    entity_id: str
    mention_count_30d: int
    tracking: bool
    can_track: bool
    drops: List[DropOut]
    next_cursor: Optional[str] = None
    has_more: bool = False


class UserProfileOut(_Strict):
    """The author's Drops, limited to the *viewer's* dealers. Two viewers can see different counts."""

    user_id: UUID
    name: str
    handle: Optional[str] = None
    is_following: bool
    can_track: bool
    drops: List[DropOut]
    next_cursor: Optional[str] = None
    has_more: bool = False


class ReportBody(_Strict):
    target_type: Literal["post", "comment"]
    target_id: UUID
    reason: str = Field(min_length=MIN_REPORT_REASON_CHARS, max_length=MAX_REPORT_REASON_CHARS)


class ReportOut(_Strict):
    id: UUID
    target_type: str
    target_id: UUID
    status: str
    created_at: datetime


class AdminReportOut(_Strict):
    id: UUID
    target_type: str
    target_id: UUID
    post_id: UUID
    reason: str
    status: str
    reporter_name: str
    author_name: str
    dealership_name: str
    text: str
    content_removed: bool
    created_at: datetime
    reviewed_at: Optional[datetime] = None


class AdminReportListOut(_Strict):
    reports: List[AdminReportOut]
