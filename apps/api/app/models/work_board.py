"""Work Board models — tracked tasks for admin/rep actions."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID

from . import Base


class WorkBoardItem(Base):
    __tablename__ = "work_board_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    kind = Column(String(32), nullable=False)
    title = Column(String(512), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(String(16), nullable=False, default="todo")
    priority = Column(String(16), nullable=False, default="normal")
    assignee_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"))
    created_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    source_course_id = Column(
        UUID(as_uuid=True), ForeignKey("hatch_courses.id", ondelete="CASCADE")
    )
    source_scenario_id = Column(
        UUID(as_uuid=True), ForeignKey("playground_scenarios.id", ondelete="CASCADE")
    )
    source_enrollment_id = Column(
        UUID(as_uuid=True), ForeignKey("hatch_enrollments.id", ondelete="CASCADE")
    )
    source_assignment_id = Column(
        UUID(as_uuid=True), ForeignKey("playground_scenario_assignments.id", ondelete="CASCADE")
    )
    action_url = Column(String(512), nullable=True)
    action_label = Column(String(128), nullable=True)
    due_date = Column(Date, nullable=True)
    auto_generated = Column(Boolean, nullable=False, default=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )


class WorkBoardItemAssignee(Base):
    """Additional people assigned to a ticket, beyond its primary `assignee_id`."""

    __tablename__ = "work_board_item_assignees"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    work_board_item_id = Column(
        UUID(as_uuid=True),
        ForeignKey("work_board_items.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class WorkBoardDigestLog(Base):
    __tablename__ = "work_board_digest_log"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    sent_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
