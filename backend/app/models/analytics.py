"""
Analytics Models - SQLAlchemy models for the analytics schema.

These models track user behavior during learning sessions, including
page duration, module time, progress tracking, and quiz answer analysis.
"""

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
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base


class LearningSession(Base):
    """
    Tracks discrete learning sessions (continuous engagement periods).

    A session starts when user opens learning page and ends after 30-minute
    inactivity, tab close, or explicit logout.
    """

    __tablename__ = "learning_sessions"
    __table_args__ = {"schema": "analytics"}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    enrollment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_enrollments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    started_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    ended_at = Column(DateTime(timezone=True), nullable=True)
    last_activity_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    status = Column(
        String(20), nullable=False, default="active"
    )  # active, completed, abandoned, expired
    device_type = Column(String(20), nullable=True)  # desktop, mobile, tablet
    total_duration_seconds = Column(Integer, nullable=False, default=0)
    modules_visited = Column(Integer, nullable=False, default=0)
    blocks_completed = Column(Integer, nullable=False, default=0)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    user = relationship("Profile", backref="learning_sessions")
    enrollment = relationship("HatchEnrollment", backref="learning_sessions")
    organization = relationship("Organization", backref="learning_sessions")
    events = relationship(
        "LearningEvent",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="LearningEvent.sequence_number",
    )
    block_engagements = relationship(
        "BlockEngagement",
        back_populates="session",
        cascade="all, delete-orphan",
    )
    quiz_answers = relationship(
        "QuizAnswerAnalysis",
        back_populates="session",
        cascade="all, delete-orphan",
    )


class LearningEvent(Base):
    """
    Immutable event ledger for all learning interactions.

    Events are recorded when user exits/completes an action (exit-based tracking).
    Event types: session, navigation, module, block, quiz, call, progress
    """

    __tablename__ = "learning_events"
    __table_args__ = {"schema": "analytics"}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("analytics.learning_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type = Column(
        String(50), nullable=False
    )  # session, navigation, module, block, quiz, call, progress
    event_name = Column(
        String(100), nullable=False
    )  # e.g., session.started, block.completed
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    block_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_content_blocks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    event_data = Column(JSONB, nullable=True, default=dict)
    sequence_number = Column(Integer, nullable=False)
    server_timestamp = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

    # Relationships
    session = relationship("LearningSession", back_populates="events")
    user = relationship("Profile", backref="learning_events")
    module = relationship("HatchModule", backref="learning_events")
    block = relationship("HatchModuleContentBlock", backref="learning_events")


class BlockEngagement(Base):
    """
    Per-block time tracking (denormalized for queries).

    One record per session-block pair, tracking cumulative view time
    and completion status.
    """

    __tablename__ = "block_engagement"
    __table_args__ = {"schema": "analytics"}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("analytics.learning_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    block_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_content_blocks.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    block_type = Column(String(20), nullable=False)  # reading, inline_quiz, inline_call
    first_viewed_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    total_view_time_seconds = Column(Integer, nullable=False, default=0)
    max_scroll_depth_percent = Column(Float, nullable=False, default=0.0)  # 0.0 to 1.0
    is_completed = Column(Boolean, nullable=False, default=False)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    session = relationship("LearningSession", back_populates="block_engagements")
    block = relationship("HatchModuleContentBlock", backref="block_engagements")


class QuizAnswerAnalysis(Base):
    """
    Detailed quiz answer tracking for learning insights.

    Records each quiz answer with timing and correctness for
    analyzing question difficulty and learning patterns.
    """

    __tablename__ = "quiz_answer_analysis"
    __table_args__ = {"schema": "analytics"}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("analytics.learning_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    quiz_type = Column(String(20), nullable=False)  # inline, assessment
    question_index = Column(Integer, nullable=False)
    question_text = Column(Text, nullable=False)
    selected_answer_index = Column(Integer, nullable=False)
    correct_answer_index = Column(Integer, nullable=False)
    is_correct = Column(Boolean, nullable=False)
    time_to_answer_seconds = Column(Integer, nullable=True)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

    # Relationships
    session = relationship("LearningSession", back_populates="quiz_answers")
    module = relationship("HatchModule", backref="quiz_answer_analyses")
