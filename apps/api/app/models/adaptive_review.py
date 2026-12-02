"""SQLAlchemy models for Adaptive Review (ar_* tables)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    PrimaryKeyConstraint,
    SmallInteger,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class ArConcept(Base):
    __tablename__ = "ar_concepts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("hatch_courses.id", ondelete="SET NULL"), nullable=True
    )
    name = Column(Text, nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    items = relationship("ArKnowledgeItem", secondary="ar_item_concepts", back_populates="concepts")


class ArConceptPrerequisite(Base):
    __tablename__ = "ar_concept_prerequisites"
    __table_args__ = (PrimaryKeyConstraint("concept_id", "prerequisite_id"),)

    concept_id = Column(
        UUID(as_uuid=True), ForeignKey("ar_concepts.id", ondelete="CASCADE"), nullable=False
    )
    prerequisite_id = Column(
        UUID(as_uuid=True), ForeignKey("ar_concepts.id", ondelete="CASCADE"), nullable=False
    )


class ArKnowledgeItem(Base):
    __tablename__ = "ar_knowledge_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("hatch_courses.id", ondelete="SET NULL"), nullable=True
    )
    lesson_id = Column(
        UUID(as_uuid=True), ForeignKey("hatch_modules.id", ondelete="SET NULL"), nullable=True
    )
    title = Column(Text, nullable=False)
    source_text = Column(Text, nullable=False, default="")
    difficulty = Column(SmallInteger, nullable=False, default=3)
    status = Column(String(20), nullable=False, default="draft")
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    concepts = relationship("ArConcept", secondary="ar_item_concepts", back_populates="items")
    questions = relationship("ArQuestion", back_populates="item", cascade="all, delete-orphan")


class ArItemConcept(Base):
    __tablename__ = "ar_item_concepts"
    __table_args__ = (PrimaryKeyConstraint("item_id", "concept_id"),)

    item_id = Column(
        UUID(as_uuid=True), ForeignKey("ar_knowledge_items.id", ondelete="CASCADE"), nullable=False
    )
    concept_id = Column(
        UUID(as_uuid=True), ForeignKey("ar_concepts.id", ondelete="CASCADE"), nullable=False
    )


class ArQuestion(Base):
    __tablename__ = "ar_questions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    item_id = Column(
        UUID(as_uuid=True),
        ForeignKey("ar_knowledge_items.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    format = Column(String(32), nullable=False)
    prompt = Column(Text, nullable=False)
    payload = Column(JSONB, nullable=False, default=dict)
    explanation = Column(Text, nullable=True)
    difficulty = Column(SmallInteger, nullable=False, default=3)
    source = Column(String(20), nullable=False, default="authored")
    review_status = Column(String(20), nullable=False, default="pending")
    quality_score = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )

    item = relationship("ArKnowledgeItem", back_populates="questions")


class ArUserItemState(Base):
    __tablename__ = "ar_user_item_state"
    __table_args__ = (PrimaryKeyConstraint("user_id", "item_id"),)

    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    item_id = Column(
        UUID(as_uuid=True), ForeignKey("ar_knowledge_items.id", ondelete="CASCADE"), nullable=False
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    half_life_hours = Column(Float, nullable=False, default=24.0)
    last_reviewed_at = Column(DateTime(timezone=True), nullable=True)
    next_due_at = Column(DateTime(timezone=True), nullable=True)
    correct_count = Column(Integer, nullable=False, default=0)
    wrong_count = Column(Integer, nullable=False, default=0)
    streak = Column(Integer, nullable=False, default=0)
    lapses = Column(Integer, nullable=False, default=0)
    avg_response_ms = Column(Integer, nullable=True)
    status = Column(String(20), nullable=False, default="new")
    algo_version = Column(Integer, nullable=False, default=1)
    last_format = Column(String(32), nullable=True)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )


class ArReviewSession(Base):
    __tablename__ = "ar_review_sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    kind = Column(String(32), nullable=False)
    course_id = Column(
        UUID(as_uuid=True), ForeignKey("hatch_courses.id", ondelete="SET NULL"), nullable=True
    )
    lesson_id = Column(
        UUID(as_uuid=True), ForeignKey("hatch_modules.id", ondelete="SET NULL"), nullable=True
    )
    started_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    summary = Column(JSONB, nullable=False, default=dict)
    queue_state = Column(JSONB, nullable=False, default=dict)

    attempts = relationship("ArAttempt", back_populates="session", cascade="all, delete-orphan")


class ArAttempt(Base):
    __tablename__ = "ar_attempts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("ar_review_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    item_id = Column(
        UUID(as_uuid=True), ForeignKey("ar_knowledge_items.id", ondelete="CASCADE"), nullable=False
    )
    question_id = Column(
        UUID(as_uuid=True), ForeignKey("ar_questions.id", ondelete="CASCADE"), nullable=False
    )
    format = Column(String(32), nullable=False)
    correct = Column(Boolean, nullable=True)
    score = Column(Float, nullable=True)
    response_ms = Column(Integer, nullable=True)
    hint_used = Column(Boolean, nullable=False, default=False)
    user_answer = Column(JSONB, nullable=True)
    llm_feedback = Column(JSONB, nullable=True)
    p_recall_before = Column(Float, nullable=True)
    idempotency_key = Column(String(128), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    session = relationship("ArReviewSession", back_populates="attempts")


class ArUserConceptMastery(Base):
    __tablename__ = "ar_user_concept_mastery"
    __table_args__ = (PrimaryKeyConstraint("user_id", "concept_id"),)

    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    concept_id = Column(
        UUID(as_uuid=True), ForeignKey("ar_concepts.id", ondelete="CASCADE"), nullable=False
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    mastery = Column(Float, nullable=False, default=0.0)
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )


class ArNotificationPreferences(Base):
    __tablename__ = "ar_notification_preferences"

    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), primary_key=True
    )
    enabled = Column(Boolean, nullable=False, default=True)
    frequency = Column(String(32), nullable=False, default="daily")
    quiet_hours_start = Column(SmallInteger, nullable=True)
    quiet_hours_end = Column(SmallInteger, nullable=True)
    timezone = Column(String(64), nullable=False, default="UTC")
    updated_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow
    )


class ArNotificationQueue(Base):
    __tablename__ = "ar_notification_queue"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    kind = Column(String(64), nullable=False)
    payload = Column(JSONB, nullable=False, default=dict)
    send_after = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(20), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class ArLlmUsageLog(Base):
    __tablename__ = "ar_llm_usage_log"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="SET NULL"), nullable=True
    )
    purpose = Column(String(64), nullable=False)
    model = Column(String(64), nullable=False)
    prompt_tokens = Column(Integer, nullable=False, default=0)
    completion_tokens = Column(Integer, nullable=False, default=0)
    cost_usd = Column(Float, nullable=False, default=0.0)
    latency_ms = Column(Integer, nullable=True)
    cache_hit = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class ArLlmCache(Base):
    __tablename__ = "ar_llm_cache"

    key = Column(Text, primary_key=True)
    response = Column(JSONB, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
