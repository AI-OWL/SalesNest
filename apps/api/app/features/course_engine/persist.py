"""Atomically persist a validated blueprint onto hatch_courses + modules + SRS queues."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID, uuid4

from app.core.database import get_db_session
from app.features.course_engine.schemas import CourseBlueprint
from app.models.course_engine import (
    CourseFlashcardSrs,
    CourseLessonProgress,
    CourseSpacedReinforcement,
)
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)


def _parse_due(value: str) -> datetime:
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except Exception:
        return datetime.now(timezone.utc)


def persist_blueprint(
    blueprint: Dict[str, Any],
    *,
    course_id: UUID,
    organization_id: UUID,
    user_id: UUID,
    course_title: Optional[str] = None,
) -> Dict[str, Any]:
    CourseBlueprint.model_validate(blueprint)
    title = (course_title or "").strip()
    if not title:
        year = blueprint.get("modelYear") or ""
        make = blueprint.get("make") or ""
        model = blueprint.get("model") or blueprint.get("vehicleQuery") or "Vehicle"
        title = f"{year} {make} {model} sales training".strip()[:255]

    with get_db_session() as db:
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == course_id, HatchCourse.organization_id == organization_id)
            .first()
        )
        if not course:
            raise ValueError("Course not found")

        course.title = title
        course.description = (blueprint.get("disclosure") or course.description or "")[:2000]
        course.blueprint = blueprint
        course.blueprint_status = blueprint.get("status")
        course.goal = (
            f"Sell {blueprint.get('vehicleQuery')} with verified facts and policy guardrails."
        )
        course.updated_at = datetime.utcnow()

        for module in list(course.modules or []):
            db.delete(module)
        db.flush()

        db.query(CourseSpacedReinforcement).filter(
            CourseSpacedReinforcement.course_id == course_id
        ).delete()
        db.query(CourseFlashcardSrs).filter(
            CourseFlashcardSrs.course_id == course_id,
            CourseFlashcardSrs.user_id == user_id,
        ).delete()
        db.query(CourseLessonProgress).filter(
            CourseLessonProgress.course_id == course_id,
            CourseLessonProgress.user_id == user_id,
        ).delete()

        for index, module in enumerate(blueprint.get("modules") or []):
            lessons = module.get("lessons") or []
            row = HatchModule(
                id=uuid4(),
                course_id=course_id,
                title=str(module.get("title") or f"Module {index+1}")[:255],
                description=str(module.get("objective") or "")[:2000],
                order_index=index,
                is_required=True,
                block_flow=["course_lesson"] * len(lessons),
                module_metadata={
                    "course_engine": True,
                    "code": module.get("code"),
                    "skillTags": module.get("skillTags") or [],
                    "blueprintModuleId": module.get("id"),
                },
                objectives=[module.get("objective")] if module.get("objective") else [],
                estimated_minutes=sum(int(les.get("durationMinutes") or 8) for les in lessons),
                status="ready",
            )
            db.add(row)
            db.flush()
            for lesson_index, lesson in enumerate(lessons):
                block = HatchModuleContentBlock(
                    id=uuid4(),
                    module_id=row.id,
                    block_type="course_lesson",
                    order_index=lesson_index,
                    title=clamp_hatch_block_title(str(lesson.get("title") or "Lesson")),
                    content=lesson,
                    provenance=(
                        "verified" if blueprint.get("status") == "verified" else "ai_suggested"
                    ),
                    source_ids=[
                        str(src.get("id"))
                        for src in (blueprint.get("groundingSources") or [])
                        if src.get("id")
                    ][:12],
                    status="ready",
                    estimated_seconds=int(lesson.get("durationMinutes") or 8) * 60,
                    lesson_key=str(lesson.get("id") or f"lesson-{lesson_index+1}")[:128],
                    lesson_title=str(lesson.get("title") or "Lesson")[:255],
                    sort_order=lesson_index,
                    required=True,
                )
                db.add(block)
                db.add(
                    CourseLessonProgress(
                        organization_id=organization_id,
                        user_id=user_id,
                        course_id=course_id,
                        lesson_id=str(lesson.get("id")),
                        status="not_started",
                    )
                )
                for card in lesson.get("flashcards") or []:
                    srs = card.get("srs") or {}
                    db.add(
                        CourseFlashcardSrs(
                            organization_id=organization_id,
                            user_id=user_id,
                            course_id=course_id,
                            flashcard_id=str(card.get("id")),
                            reps=int(srs.get("reps") or 0),
                            interval_days=int(srs.get("intervalDays") or 0),
                            ease_factor=float(srs.get("easeFactor") or 2.5),
                            due_at=_parse_due(str(srs.get("dueAt") or "")),
                        )
                    )

        for item in blueprint.get("spacedReinforcement") or []:
            db.add(
                CourseSpacedReinforcement(
                    organization_id=organization_id,
                    course_id=course_id,
                    lesson_id=str(item.get("lessonId")),
                    kind=str(item.get("kind") or "plus_7d"),
                    offset_days=int(item.get("offsetDays") or 7),
                    due_at=_parse_due(str(item.get("dueAt") or "")),
                    flashcard_ids=item.get("flashcardIds") or [],
                )
            )

        db.flush()
        return {
            "course_id": str(course_id),
            "module_count": len(blueprint.get("modules") or []),
            "title": title,
        }
