import uuid
from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class Skill(Base):
    """Skill definition (e.g., Discovery, Objection Handling, Negotiation, Closing)"""

    __tablename__ = "skills"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False, unique=True)
    description = Column(Text, nullable=True)
    category = Column(String, nullable=True)
    is_active = Column(String, nullable=False, default="true")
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
    skill_scores = relationship(
        "SkillScore", back_populates="skill", cascade="all, delete-orphan"
    )
    ai_analyses = relationship(
        "AIAnalysis", back_populates="skill", cascade="all, delete-orphan"
    )
    manager_feedbacks = relationship(
        "ManagerFeedback", back_populates="skill", cascade="all, delete-orphan"
    )


class SkillScore(Base):
    """Computed skill score per rep/skill/period (daily/weekly aggregates)"""

    __tablename__ = "skill_scores"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rep_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)
    skill_id = Column(UUID(as_uuid=True), ForeignKey("skills.id"), nullable=False)
    period_start = Column(
        DateTime(timezone=True), nullable=False
    )  # Start of period (weekStart, dayStart)
    period_type = Column(String, nullable=False)  # 'daily' or 'weekly'
    score_normalized = Column(Numeric(5, 2), nullable=False)  # 0-100
    contributors = Column(
        JSONB, nullable=False, default=dict
    )  # {training: 50, ai: 30, feedback: 20}
    sample_size = Column(
        Integer, nullable=False, default=0
    )  # Number of sessions contributing
    trend_slope = Column(Numeric(5, 2), nullable=True)  # Linear regression slope
    delta = Column(Numeric(5, 2), nullable=True)  # Change vs previous period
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
    rep = relationship("Profile", back_populates="skill_scores")
    skill = relationship("Skill", back_populates="skill_scores")

    # Unique constraint: one score per rep/skill/period
    __table_args__ = (
        Index(
            "idx_skill_scores_rep_skill_period",
            "rep_id",
            "skill_id",
            "period_start",
            "period_type",
            unique=True,
        ),
    )


class AIAnalysis(Base):
    """AI analysis per session/skill with sentiment, pacing, clarity, empathy"""

    __tablename__ = "ai_analyses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rep_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)
    session_id = Column(
        UUID(as_uuid=True), ForeignKey("training_sessions.id"), nullable=False
    )
    skill_id = Column(UUID(as_uuid=True), ForeignKey("skills.id"), nullable=False)
    sentiment = Column(Numeric(3, 2), nullable=False)  # -1 to 1
    pacing_score = Column(Numeric(3, 2), nullable=False)  # 0 to 1
    clarity_score = Column(Numeric(3, 2), nullable=False)  # 0 to 1
    empathy_score = Column(Numeric(3, 2), nullable=False)  # 0 to 1
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

    # Relationships
    rep = relationship("Profile", back_populates="ai_analyses")
    session = relationship("TrainingSession", back_populates="ai_analyses")
    skill = relationship("Skill", back_populates="ai_analyses")


class ManagerFeedback(Base):
    """Manager feedback/rating per session/skill"""

    __tablename__ = "manager_feedbacks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rep_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)
    session_id = Column(
        UUID(as_uuid=True), ForeignKey("training_sessions.id"), nullable=False
    )
    skill_id = Column(UUID(as_uuid=True), ForeignKey("skills.id"), nullable=False)
    manager_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)
    rating = Column(Integer, nullable=False)  # 1-5
    comment = Column(Text, nullable=True)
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
    rep = relationship(
        "Profile", foreign_keys=[rep_id], back_populates="manager_feedbacks_received"
    )
    manager = relationship(
        "Profile", foreign_keys=[manager_id], back_populates="manager_feedbacks_given"
    )
    session = relationship("TrainingSession", back_populates="manager_feedbacks")
    skill = relationship("Skill", back_populates="manager_feedbacks")
