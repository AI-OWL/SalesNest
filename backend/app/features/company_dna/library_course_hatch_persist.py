"""Persist an LLM library-course outline as a Hatch draft course + draft modules."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.features.company_dna.schemas import LibraryCourseGenResponse
from app.features.hatch_courses.course_pedagogy import (
    build_module_block_flow,
    lesson_titles_from_module,
    pedagogy_module_metadata,
    pick_module_activity,
)
from app.features.hatch_courses.service import HatchCourseService

logger = logging.getLogger(__name__)


def derive_library_audience_tag(audience: List[str]) -> Optional[str]:
    """Map upload / wizard audience labels to a short tag for library cards."""
    if not audience:
        return None
    blob = " ".join(str(x) for x in audience if str(x).strip()).lower()
    if "new hire" in blob or "onboarding" in blob or "ramp" in blob:
        return "new_hire"
    if "existing" in blob:
        return "existing"
    if "experienced" in blob or "tenured" in blob:
        return "experienced"
    if "manager" in blob:
        return "manager"
    if "all rep" in blob:
        return "all_reps"
    return "mixed"


def persist_outline_to_hatch(
    organization_id: UUID,
    user_id: UUID,
    outline: LibraryCourseGenResponse,
    *,
    library_audience: Optional[str] = None,
    creation_brief: str = "",
    difficulty: str = "standard",
    expectations: str = "",
) -> Dict[str, Any]:
    """
    Create a HatchCourse and one HatchModule per outline module.
    Each module gets a validated default block_flow shell (content blocks can be filled in Hatch UI / AI flows).
    """
    svc = HatchCourseService()
    cd = (outline.course_description or "").strip()
    la = (library_audience or "").strip()[:32] or None
    course = svc.create_course(
        organization_id=organization_id,
        created_by=user_id,
        title=(outline.course_title or "Generated course")[:255],
        description=cd[:8000] if cd else None,
        library_audience=la,
    )
    course_id = UUID(str(course["id"]))
    count = 0
    brief = (creation_brief or "").strip()
    for i, mod in enumerate(outline.modules):
        md = (mod.description or "").strip()
        titles = lesson_titles_from_module(mod)
        num_lessons = len(titles) if titles else 3
        activity = pick_module_activity(mod.title or "")
        flow = build_module_block_flow(
            num_lessons,
            activity=activity,
            module_title=mod.title or "",
        )
        meta = pedagogy_module_metadata(
            creation_brief=brief,
            lesson_topics=titles,
            difficulty=difficulty,
            expectations=expectations,
        )
        svc.add_module(
            course_id,
            organization_id,
            {
                "title": (mod.title or f"Module {i + 1}")[:255],
                "description": md[:8000] if md else None,
                "order_index": i + 1,
                "status": "draft",
                "block_flow": flow,
                "has_milestone_call": False,
                "has_assessment_quiz": False,
                "module_metadata": meta,
            },
        )
        count += 1
    logger.info("library_course_hatch_persist: course=%s modules=%s", course_id, count)
    return {"course_id": str(course_id), "module_count": count}
