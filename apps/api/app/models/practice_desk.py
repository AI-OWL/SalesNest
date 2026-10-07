"""Practice Desk tables. A chat shell over Open House Practice, not a copy of it."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class PracticeDeskFolder(Base):
    __tablename__ = "practice_desk_folders"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    name = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class PracticeDeskSession(Base):
    __tablename__ = "practice_desk_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    title = Column(Text, nullable=True)
    title_source = Column(String(8), nullable=False, default="auto")
    domain_type = Column(String(32), nullable=False, default="real_estate_listing")
    status = Column(String(16), nullable=False, default="draft")
    status_detail = Column(Text, nullable=True)
    folder_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practice_desk_folders.id", ondelete="SET NULL"),
        nullable=True,
    )
    linked_domain_entity_id = Column(UUID(as_uuid=True), nullable=True)
    ingest_state = Column(JSONB, nullable=False, default=dict)
    forked_from_session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practice_desk_sessions.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)
    archived_at = Column(DateTime(timezone=True), nullable=True)


class PracticeDeskMessage(Base):
    __tablename__ = "practice_desk_messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practice_desk_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    role = Column(String(32), nullable=False)
    stage = Column(String(16), nullable=False)
    content = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class PracticeDeskFile(Base):
    __tablename__ = "practice_desk_files"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    owner_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    file_name = Column(Text, nullable=False)
    content_type = Column(Text, nullable=True)
    text_content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class PracticeDeskShare(Base):
    __tablename__ = "practice_desk_shares"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practice_desk_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    shared_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    shared_with = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=True
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class RepGroup(Base):
    __tablename__ = "rep_groups"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    name = Column(Text, nullable=False)
    created_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class RepGroupMember(Base):
    __tablename__ = "rep_group_members"

    group_id = Column(
        UUID(as_uuid=True), ForeignKey("rep_groups.id", ondelete="CASCADE"), primary_key=True
    )
    profile_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    added_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class PracticeDeskAssignment(Base):
    __tablename__ = "practice_desk_assignments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practice_desk_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    listing_id = Column(
        UUID(as_uuid=True), ForeignKey("listings.id", ondelete="SET NULL"), nullable=True
    )
    assigned_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    assigned_to_group_id = Column(
        UUID(as_uuid=True), ForeignKey("rep_groups.id", ondelete="CASCADE"), nullable=False
    )
    due_at = Column(DateTime(timezone=True), nullable=True)
    overdue_notified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class PracticeDeskAssignmentCompletion(Base):
    __tablename__ = "practice_desk_assignment_completions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    assignment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practice_desk_assignments.id", ondelete="CASCADE"),
        nullable=False,
    )
    rep_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    rep_session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("practice_desk_sessions.id", ondelete="SET NULL"),
        nullable=True,
    )
    status = Column(String(16), nullable=False, default="not_started")
    best_score = Column(Integer, nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)
