"""One answered item on a hatch quiz attempt. Pass/fail stays on the parent row."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchQuizAttemptItem(Base):
    __tablename__ = "hatch_quiz_attempt_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attempt_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_quiz_attempts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    objective_key = Column(String(128), nullable=True)
    variant_id = Column(String(128), nullable=True)
    answer = Column(JSONB, nullable=True)
    correct = Column(Boolean, nullable=False)
    critical = Column(Boolean, nullable=False, default=False)
    confidence = Column(String(32), nullable=True)
    time_ms = Column(Integer, nullable=True)
    source_version = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    attempt = relationship("HatchQuizAttempt", back_populates="items")
