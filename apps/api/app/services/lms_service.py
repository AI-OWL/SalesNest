"""
LMS database synchronization for newly created course modules and enrollments.
"""

from __future__ import annotations

from typing import Any, Optional
from uuid import UUID

from app.core.database import get_db_session
from app.models import HatchCourse, HatchModule


def list_course_modules(course_id: UUID) -> list[dict[str, Any]]:
    """Return module summaries for a Hatch course."""
    with get_db_session() as db:
        modules = (
            db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .order_by(HatchModule.order_index)
            .all()
        )
        return [
            {
                "id": str(m.id),
                "title": m.title,
                "order_index": m.order_index,
            }
            for m in modules
        ]


def get_course_summary(course_id: UUID) -> Optional[dict[str, Any]]:
    """Fetch a lightweight course record for LMS sync."""
    with get_db_session() as db:
        course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
        if not course:
            return None
        return {
            "id": str(course.id),
            "title": course.title,
            "organization_id": str(course.organization_id),
        }
