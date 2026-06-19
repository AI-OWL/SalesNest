"""Call capture domain models — rep-scoped connections and captured calls."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class CallCaptureConnection(Base):
    __tablename__ = "call_capture_connections"
    __table_args__ = (
        UniqueConstraint(
            "organization_id",
            "profile_id",
            "provider",
            name="call_capture_connections_unique",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider = Column(String(50), nullable=False)
    status = Column(String(32), nullable=False, default="disconnected")
    connection_kind = Column(String(32), nullable=False, default="oauth")
    bot_status = Column(String(32), nullable=False, default="inactive")
    credentials_encrypted = Column(Text, nullable=True)
    config = Column(JSONB, nullable=False, default=dict)
    last_call_at = Column(DateTime(timezone=True), nullable=True)
    last_error = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )


class CallCaptureOAuthState(Base):
    __tablename__ = "call_capture_oauth_states"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    state_token = Column(String(128), nullable=False, unique=True)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider = Column(String(50), nullable=False)
    code_verifier = Column(String(256), nullable=False)
    redirect_uri = Column(Text, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    consumed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class CapturedCall(Base):
    __tablename__ = "captured_calls"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    provider = Column(String(50), nullable=False)
    external_meeting_id = Column(String(512), nullable=True)
    title = Column(String(512), nullable=True)
    status = Column(String(32), nullable=False, default="scheduled")
    transcript_status = Column(String(32), nullable=False, default="pending")
    analysis_status = Column(String(32), nullable=False, default="pending")
    started_at = Column(DateTime(timezone=True), nullable=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    duration_seconds = Column(Integer, nullable=True)
    recording_url = Column(Text, nullable=True)
    meeting_url = Column(Text, nullable=True)
    bot_joined_at = Column(DateTime(timezone=True), nullable=True)
    admin_review_status = Column(String(32), nullable=False, default="pending")
    analysis_summary = Column(JSONB, nullable=False, default=dict)
    call_metadata = Column("metadata", JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )


class CapturedCallTranscript(Base):
    __tablename__ = "captured_call_transcripts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    captured_call_id = Column(
        UUID(as_uuid=True),
        ForeignKey("captured_calls.id", ondelete="CASCADE"),
        nullable=False,
    )
    speaker_label = Column(String(128), nullable=True)
    speaker_profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    text = Column(Text, nullable=False)
    started_at = Column(DateTime(timezone=True), nullable=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    confidence = Column(Float, nullable=True)
    is_final = Column(Boolean, nullable=False, default=True)
    segment_metadata = Column("metadata", JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class UnifiedSession(Base):
    """Live → processing → rep review → admin release state machine."""

    __tablename__ = "unified_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    sales_rep_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    client_name = Column(String(255), nullable=True)
    channel = Column(String(50), nullable=False)
    provider = Column(String(50), nullable=True)
    state = Column(String(32), nullable=False, default="PROCESSING")
    raw_transcript = Column(JSONB, nullable=False, default=list)
    corrected_transcript = Column(JSONB, nullable=False, default=list)
    transcript_corrections = Column(JSONB, nullable=False, default=list)
    ai_analysis = Column(JSONB, nullable=True)
    tactical_corrections = Column(JSONB, nullable=False, default=list)
    rep_feedback = Column(Text, nullable=True)
    meeting_url = Column(Text, nullable=True)
    external_meeting_id = Column(String(512), nullable=True)
    recall_bot_id = Column(String(128), nullable=True)
    gateway_session_key = Column(String(128), nullable=True)
    started_at = Column(DateTime(timezone=True), nullable=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    released_at = Column(DateTime(timezone=True), nullable=True)
    released_by = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"))
    rep_viewed_at = Column(DateTime(timezone=True), nullable=True)
    flagged_for_1on1 = Column(Boolean, nullable=False, default=False)
    manager_score = Column(Integer, nullable=True)
    manager_coaching_notes = Column(Text, nullable=True)
    processing_error = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
