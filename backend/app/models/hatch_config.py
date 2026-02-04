"""
Hatch Config Model - Stores Hatch onboarding program configuration
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchConfig(Base):
    __tablename__ = "hatch_config"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id"),
        nullable=False,
        unique=True,
        index=True,
    )

    # --- Item 2: Sales Outcomes ---
    sales_outcomes = Column(JSONB, nullable=True, default=list)

    # --- Item 3: Product & Messaging Context ---
    product_description = Column(Text, nullable=True)
    core_value_proposition = Column(Text, nullable=True)
    common_objections = Column(JSONB, nullable=True, default=list)
    common_buying_scenarios = Column(JSONB, nullable=True, default=list)

    # --- Item 6: Training Structure ---
    training_duration = Column(String(50), nullable=True, default="standard")
    training_mix = Column(
        JSONB,
        nullable=True,
        default=lambda: {"reading": 30, "ai_calls": 40, "quizzes": 30},
    )
    min_ai_calls = Column(Integer, nullable=True, default=5)
    min_passing_score = Column(Integer, nullable=True, default=70)

    # --- Item 5: Completion Rules ---
    # Default to None so is_not_None check works for "has been explicitly set"
    must_complete_all_modules = Column(Boolean, nullable=True, default=None)
    can_skip_optional = Column(Boolean, nullable=True, default=None)
    can_retry_failed = Column(Boolean, nullable=True, default=None)

    # --- Item 4: Curriculum Generation Status ---
    curriculum_generated = Column(Boolean, nullable=False, default=False)

    # --- Overall Setup Status ---
    setup_completed = Column(Boolean, nullable=False, default=False)

    setup_checklist_progress = Column(
        JSONB,
        nullable=False,
        default=lambda: {
            "company_dna": False,
            "sales_outcomes": False,
            "product_context": False,
            "generate_curriculum": False,
            "completion_rules": False,
            "training_structure": False,
            "invite_new_hires": False,
        },
    )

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
    organization = relationship("Organization", back_populates="hatch_config")
