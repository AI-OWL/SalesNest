"""Deal Feed tables. Users are profiles. Dealerships are organizations."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Computed,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, TSVECTOR, UUID
from sqlalchemy.orm import deferred

from . import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class FeedPost(Base):
    __tablename__ = "posts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    author_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    drop_type = Column(String(32), nullable=False)
    raw_text = Column(Text, nullable=False)
    sanitized_text = Column(Text, nullable=False)
    # Deprecated: attachments live in post_media. Kept for rollback of older Drops.
    media = Column(JSONB, nullable=False, default=list)
    win_tag = Column(String(32), nullable=False, default="none")
    reply_audience = Column(String(16), nullable=False, default="floor")
    linked_deal_id = Column(
        UUID(as_uuid=True), ForeignKey("leads.id", ondelete="SET NULL"), nullable=True
    )
    safety_status = Column(String(16), nullable=False, default="pending")
    reply_count = Column(Integer, nullable=False, default=0)
    reaction_counts = Column(
        JSONB, nullable=False, default=lambda: {"fire": 0, "clutch": 0, "learned": 0}
    )
    published_at = Column(DateTime(timezone=True), nullable=True)
    flagged_at = Column(DateTime(timezone=True), nullable=True)
    moderated_at = Column(DateTime(timezone=True), nullable=True)
    moderated_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    moderation_reason = Column(Text, nullable=True)
    # Set only by platform moderation. An author's own delete still removes the row.
    is_deleted = Column(Boolean, nullable=False, default=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)
    deleted_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    # At most one shared news item. news_card is the snapshot shown on the Drop, kept after the item retires.
    market_news_id = Column(
        UUID(as_uuid=True), ForeignKey("market_pulse_items.id", ondelete="SET NULL"), nullable=True
    )
    company_news_id = Column(
        UUID(as_uuid=True), ForeignKey("company_news_items.id", ondelete="SET NULL"), nullable=True
    )
    store_pulse_id = Column(
        UUID(as_uuid=True), ForeignKey("store_pulse_items.id", ondelete="SET NULL"), nullable=True
    )
    news_card = Column(JSONB, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)
    # Built from sanitized_text only; raw_text keeps client names and is never searchable.
    search_vector = deferred(
        Column(
            TSVECTOR,
            Computed("to_tsvector('english', coalesce(sanitized_text, ''))", persisted=True),
        )
    )

    __table_args__ = (
        CheckConstraint(
            "char_length(raw_text) > 0 AND char_length(raw_text) <= 10000",
            name="posts_raw_text_length",
        ),
        Index("ix_posts_dealership_created", "dealership_id", "created_at"),
        Index("ix_posts_author_created", "author_id", "created_at"),
        Index("ix_posts_dealership_safety", "dealership_id", "safety_status"),
        CheckConstraint("is_deleted = (deleted_at IS NOT NULL)", name="posts_deleted_consistent"),
        CheckConstraint(
            "num_nonnulls(market_news_id, company_news_id, store_pulse_id) <= 1",
            name="posts_one_news_ref",
        ),
        CheckConstraint(
            "num_nonnulls(market_news_id, company_news_id, store_pulse_id) = 0 OR news_card IS NOT NULL",
            name="posts_news_card_with_ref",
        ),
    )


class PostEntityTag(Base):
    """A company or domain a Drop is about. Feeds Following and Trends."""

    __tablename__ = "post_entity_tags"

    post_id = Column(
        UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), primary_key=True
    )
    entity_type = Column(String, primary_key=True)
    entity_id = Column(Text, primary_key=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint("entity_type IN ('company', 'domain')", name="post_entity_tags_valid_type"),
        CheckConstraint(
            "char_length(entity_id) BETWEEN 1 AND 200", name="post_entity_tags_entity_length"
        ),
        Index("ix_post_entity_tags_entity", "entity_type", "entity_id"),
    )


class PostHashtag(Base):
    """A lowercased #tag parsed from a Drop's scrubbed text."""

    __tablename__ = "post_hashtags"

    post_id = Column(
        UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), primary_key=True
    )
    hashtag = Column(String, primary_key=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint("hashtag ~ '^[a-z0-9_]{1,50}$'", name="post_hashtags_format"),
        Index("ix_post_hashtags_tag", "hashtag", "post_id"),
    )


class FeedNotification(Base):
    """Written in the same transaction as the Like, Share, Track, or publish that caused it."""

    __tablename__ = "notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    recipient_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    actor_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    notif_type = Column(String, nullable=False)
    target_type = Column(String, nullable=False)
    target_id = Column(UUID(as_uuid=True), nullable=False)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=True)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "notif_type IN ('like', 'comment', 'reply', 'share', 'mention', 'follow')",
            name="notifications_valid_type",
        ),
        CheckConstraint(
            "target_type IN ('post', 'comment', 'user')", name="notifications_valid_target"
        ),
        CheckConstraint("recipient_id <> actor_id", name="notifications_not_self"),
        CheckConstraint(
            "(target_type = 'user') = (post_id IS NULL)", name="notifications_post_link"
        ),
        Index("idx_notif_recipient_unread", "recipient_id", "is_read", "created_at"),
        Index("ix_notifications_recipient_created", "recipient_id", "created_at"),
        Index("ix_notifications_post", "post_id"),
        Index(
            "ux_notifications_unread_once",
            "recipient_id",
            "actor_id",
            "notif_type",
            "target_type",
            "target_id",
            unique=True,
            postgresql_where=text("NOT is_read"),
        ),
    )


class FeedReport(Base):
    """A user report. Reviewed only by platform admins, never by dealer roles."""

    __tablename__ = "reports"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    reporter_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    target_type = Column(String, nullable=False)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=False)
    comment_id = Column(
        UUID(as_uuid=True), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True
    )
    reason = Column(Text, nullable=False)
    status = Column(String, nullable=False, default="pending")
    reviewed_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "(target_type = 'post' AND comment_id IS NULL) OR (target_type = 'comment' AND comment_id IS NOT NULL)",
            name="reports_valid_target",
        ),
        CheckConstraint(
            "status IN ('pending', 'reviewed', 'actioned')", name="reports_valid_status"
        ),
        CheckConstraint(
            "char_length(btrim(reason)) BETWEEN 3 AND 500", name="reports_reason_length"
        ),
        CheckConstraint(
            "(status = 'pending') = (reviewed_at IS NULL)", name="reports_reviewed_consistent"
        ),
        Index("ix_reports_status_created", "status", "created_at"),
        Index("ix_reports_post", "post_id"),
        Index("ix_reports_comment", "comment_id"),
        Index(
            "ux_reports_post_pending",
            "reporter_id",
            "post_id",
            unique=True,
            postgresql_where=text("comment_id IS NULL AND status = 'pending'"),
        ),
        Index(
            "ux_reports_comment_pending",
            "reporter_id",
            "comment_id",
            unique=True,
            postgresql_where=text("comment_id IS NOT NULL AND status = 'pending'"),
        ),
    )


class PostMedia(Base):
    __tablename__ = "post_media"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=False)
    media_type = Column(String(16), nullable=False)
    storage_url = Column(Text, nullable=False)
    caption = Column(Text, nullable=True)
    order_index = Column(Integer, nullable=False, default=0)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    duration_sec = Column(Integer, nullable=True)
    approved = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint("media_type IN ('image', 'video')", name="post_media_valid_media_type"),
        CheckConstraint(
            "caption IS NULL OR char_length(caption) <= 500", name="post_media_caption_length"
        ),
        CheckConstraint("order_index >= 0 AND order_index < 10", name="post_media_order_index"),
        UniqueConstraint("post_id", "order_index", name="uq_post_media_post_order"),
    )


class UserTenantRole(Base):
    """Which dealers a person reads and Drops on. Resolved fresh on every feed request."""

    __tablename__ = "user_tenant_roles"

    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    tenant_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), primary_key=True
    )
    role = Column(String(16), nullable=False)
    source = Column(String(16), nullable=False, default="assigned")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "role IN ('staff', 'manager', 'owner')", name="user_tenant_roles_valid_role"
        ),
        CheckConstraint("source IN ('profile', 'assigned')", name="user_tenant_roles_valid_source"),
        Index("ix_user_tenant_roles_tenant_role", "tenant_id", "role"),
        Index(
            "uq_user_tenant_roles_one_staff",
            "user_id",
            unique=True,
            postgresql_where=text("role = 'staff'"),
        ),
    )


class FeedComment(Base):
    __tablename__ = "comments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=False)
    parent_comment_id = Column(
        UUID(as_uuid=True), ForeignKey("comments.id", ondelete="SET NULL"), nullable=True
    )
    author_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    raw_text = Column(Text, nullable=False)
    sanitized_text = Column(Text, nullable=False)
    safety_status = Column(String(16), nullable=False, default="pending")
    flagged_at = Column(DateTime(timezone=True), nullable=True)
    moderated_at = Column(DateTime(timezone=True), nullable=True)
    moderated_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    moderation_reason = Column(Text, nullable=True)
    is_deleted = Column(Boolean, nullable=False, default=False)
    deleted_at = Column(DateTime(timezone=True), nullable=True)
    deleted_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "char_length(raw_text) > 0 AND char_length(raw_text) <= 2000",
            name="comments_raw_text_length",
        ),
        CheckConstraint(
            "is_deleted = (deleted_at IS NOT NULL)", name="comments_deleted_consistent"
        ),
        Index("ix_comments_post_created", "post_id", "created_at"),
        Index("ix_comments_dealership_safety", "dealership_id", "safety_status"),
        Index("ix_comments_parent", "parent_comment_id"),
    )


class FeedShare(Base):
    """A pointer to a Drop. The Drop's content is never copied here."""

    __tablename__ = "shares"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=False)
    sharer_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    quote_comment = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)

    __table_args__ = (
        UniqueConstraint("post_id", "sharer_id", name="one_share_per_user_per_post"),
        CheckConstraint(
            "quote_comment IS NULL OR (char_length(quote_comment) > 0 AND char_length(quote_comment) <= 500)",
            name="shares_quote_length",
        ),
        Index("ix_shares_sharer_created", "sharer_id", "created_at"),
    )


class FeedReaction(Base):
    __tablename__ = "reactions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=True)
    comment_id = Column(
        UUID(as_uuid=True), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    reaction_type = Column(String(16), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "(post_id IS NOT NULL AND comment_id IS NULL) OR (post_id IS NULL AND comment_id IS NOT NULL)",
            name="reactions_one_target",
        ),
        Index(
            "uq_reactions_post_user_type",
            "post_id",
            "user_id",
            "reaction_type",
            unique=True,
            postgresql_where=text("post_id IS NOT NULL"),
        ),
        Index(
            "uq_reactions_comment_user_type",
            "comment_id",
            "user_id",
            "reaction_type",
            unique=True,
            postgresql_where=text("comment_id IS NOT NULL"),
        ),
    )


class EntityFollow(Base):
    """Who Tracks whom or what. entity_id is a profile UUID as text for 'user'."""

    __tablename__ = "entity_follows"

    follower_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    entity_type = Column(String(16), primary_key=True)
    entity_id = Column(String(200), primary_key=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "entity_type IN ('user', 'company', 'domain')", name="entity_follows_valid_entity_type"
        ),
        CheckConstraint(
            "char_length(entity_id) BETWEEN 1 AND 200", name="entity_follows_entity_id_length"
        ),
        CheckConstraint(
            "NOT (entity_type = 'user' AND entity_id = follower_id::text)",
            name="entity_follows_not_self",
        ),
        Index("ix_entity_follows_entity", "entity_type", "entity_id"),
    )


class FeedFollow(Base):
    """Deprecated: superseded by EntityFollow. Kept so a rollback can read older rows."""

    __tablename__ = "follows"

    follower_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    followee_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint("follower_id <> followee_id", name="follows_not_self"),
        Index("ix_follows_followee", "followee_id"),
    )


class FeedTag(Base):
    __tablename__ = "tags"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=True)
    comment_id = Column(
        UUID(as_uuid=True), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True
    )
    tagged_user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "(post_id IS NOT NULL AND comment_id IS NULL) OR (post_id IS NULL AND comment_id IS NOT NULL)",
            name="tags_one_target",
        ),
        Index("ix_tags_post", "post_id"),
        Index("ix_tags_comment", "comment_id"),
    )


class Recognition(Base):
    __tablename__ = "recognitions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    given_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    given_to = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    reason_tag = Column(String(32), nullable=False)
    linked_deal_id = Column(
        UUID(as_uuid=True), ForeignKey("leads.id", ondelete="SET NULL"), nullable=True
    )
    cred_points = Column(Integer, nullable=False)
    note = Column(Text, nullable=True)
    client_key = Column(String(120), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        UniqueConstraint("client_key", name="uq_recognitions_client_key"),
        Index("ix_recognitions_dealership_created", "dealership_id", "created_at"),
        Index("ix_recognitions_given_by_created", "given_by", "created_at"),
    )


class CredLedgerEntry(Base):
    __tablename__ = "cred_ledger"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    delta = Column(Integer, nullable=False)
    source_type = Column(String(32), nullable=False)
    source_id = Column(UUID(as_uuid=True), nullable=True)
    reason = Column(Text, nullable=False)
    idempotency_key = Column(String(160), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_cred_ledger_idempotency"),
        Index("ix_cred_ledger_user_created", "user_id", "created_at"),
    )


class CredRule(Base):
    __tablename__ = "cred_rules"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    action_type = Column(String(64), nullable=False)
    points = Column(Integer, nullable=False)

    __table_args__ = (
        UniqueConstraint("dealership_id", "action_type", name="uq_cred_rules_action"),
    )


class FeedSafetyLog(Base):
    __tablename__ = "feed_safety_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    target_type = Column(String(16), nullable=False)
    target_id = Column(UUID(as_uuid=True), nullable=False)
    input_text = Column(Text, nullable=False)
    output = Column(JSONB, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (Index("ix_feed_safety_logs_target", "target_type", "target_id"),)
