"""
Hatch Course Conversation Model - Stores AI agent conversation history
for course creation and editing sessions
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchCourseConversation(Base):
    __tablename__ = "hatch_course_conversations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    conversation_type = Column(String(20), nullable=False)  # creation, editing
    messages = Column(JSONB, nullable=False, default=list)
    # Schema: [
    #   {
    #     "role": "system" | "user" | "assistant",
    #     "content": "Message text",
    #     "timestamp": "2025-01-15T10:30:00Z"
    #   }
    # ]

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
    course = relationship("HatchCourse", back_populates="conversations")
