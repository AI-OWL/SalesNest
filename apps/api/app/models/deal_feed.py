"""Deal Feed tables. Users are profiles. Dealerships are organizations."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class FeedPost(Base):
    __tablename__ = "posts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    author_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    drop_type = Column(String(32), nullable=False)
    raw_text = Column(Text, nullable=False)
    sanitized_text = Column(Text, nullable=False)
    media = Column(JSONB, nullable=False, default=list)
    win_tag = Column(String(32), nullable=False, default="none")
    reply_audience = Column(String(16), nullable=False, default="floor")
    linked_deal_id = Column(UUID(as_uuid=True), ForeignKey("leads.id", ondelete="SET NULL"), nullable=True)
    safety_status = Column(String(16), nullable=False, default="pending")
    reply_count = Column(Integer, nullable=False, default=0)
    reaction_counts = Column(JSONB, nullable=False, default=lambda: {"fire": 0, "clutch": 0, "learned": 0})
    published_at = Column(DateTime(timezone=True), nullable=True)
    flagged_at = Column(DateTime(timezone=True), nullable=True)
    moderated_at = Column(DateTime(timezone=True), nullable=True)
    moderated_by = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True)
    moderation_reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)

    __table_args__ = (
        Index("ix_posts_dealership_created", "dealership_id", "created_at"),
        Index("ix_posts_author_created", "author_id", "created_at"),
        Index("ix_posts_dealership_safety", "dealership_id", "safety_status"),
    )


class FeedComment(Base):
    __tablename__ = "comments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=False)
    parent_comment_id = Column(UUID(as_uuid=True), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True)
    author_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    raw_text = Column(Text, nullable=False)
    sanitized_text = Column(Text, nullable=False)
    safety_status = Column(String(16), nullable=False, default="pending")
    flagged_at = Column(DateTime(timezone=True), nullable=True)
    moderated_at = Column(DateTime(timezone=True), nullable=True)
    moderated_by = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True)
    moderation_reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        Index("ix_comments_post_created", "post_id", "created_at"),
        Index("ix_comments_dealership_safety", "dealership_id", "safety_status"),
    )


class FeedReaction(Base):
    __tablename__ = "reactions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    post_id = Column(UUID(as_uuid=True), ForeignKey("posts.id", ondelete="CASCADE"), nullable=True)
    comment_id = Column(UUID(as_uuid=True), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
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


class FeedFollow(Base):
    __tablename__ = "follows"

    follower_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True)
    followee_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True)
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
    comment_id = Column(UUID(as_uuid=True), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True)
    tagged_user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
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
    given_by = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    given_to = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    reason_tag = Column(String(32), nullable=False)
    linked_deal_id = Column(UUID(as_uuid=True), ForeignKey("leads.id", ondelete="SET NULL"), nullable=True)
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
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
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

    __table_args__ = (UniqueConstraint("dealership_id", "action_type", name="uq_cred_rules_action"),)


class FeedSafetyLog(Base):
    __tablename__ = "feed_safety_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    target_type = Column(String(16), nullable=False)
    target_id = Column(UUID(as_uuid=True), nullable=False)
    input_text = Column(Text, nullable=False)
    output = Column(JSONB, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (Index("ix_feed_safety_logs_target", "target_type", "target_id"),)
