"""Idempotent mock course seed/delete for canonical flow QA."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import List, Optional, Tuple
from uuid import UUID

from sqlalchemy.orm import Session, joinedload

from app.features.hatch_dev.mock_course_fixture import (
    MOCK_BLOCK_FLOW,
    MOCK_COURSE_METADATA,
    MOCK_COURSE_TITLE,
    MOCK_MODULE_TITLE,
    mock_blocks,
)
from app.features.hatch_learning.data import HatchLearningData
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)


def _mock_seed_predicate():
    """SQLAlchemy filter: module is tagged with mock_seed=true."""
    return HatchModule.module_metadata["mock_seed"].astext == "true"


def find_mock_courses(db: Session, organization_id: UUID) -> List[HatchCourse]:
    """Courses that are explicitly tagged mock seeds for this org."""
    rows = (
        db.query(HatchCourse)
        .join(HatchModule, HatchModule.course_id == HatchCourse.id)
        .filter(
            HatchCourse.organization_id == organization_id,
            HatchCourse.title == MOCK_COURSE_TITLE,
            _mock_seed_predicate(),
        )
        .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
        .all()
    )
    seen: set[UUID] = set()
    out: List[HatchCourse] = []
    for course in rows:
        if course.id in seen:
            continue
        seen.add(course.id)
        if not str(course.title or "").startswith("[MOCK]"):
            continue
        out.append(course)
    return out


def delete_mock_courses(db: Session, organization_id: UUID) -> Tuple[int, Optional[UUID]]:
    """
    Remove only tagged mock courses for the org. Returns (count, last_deleted_course_id).

    Never deletes courses without mock_seed metadata on a module.
    """
    courses = find_mock_courses(db, organization_id)
    if not courses:
        return 0, None

    last_id: Optional[UUID] = None
    for course in courses:
        if course.organization_id != organization_id:
            logger.warning("Skipping mock delete — org mismatch course=%s", course.id)
            continue
        if not str(course.title or "").startswith("[MOCK]"):
            logger.warning("Skipping mock delete — title not [MOCK] course=%s", course.id)
            continue
        meta_ok = any(
            isinstance(getattr(m, "module_metadata", None), dict)
            and m.module_metadata.get("mock_seed") is True
            for m in (course.modules or [])
        )
        if not meta_ok:
            logger.warning("Skipping mock delete — missing mock_seed tag course=%s", course.id)
            continue
        last_id = course.id
        db.delete(course)
        logger.info("Deleted mock course %s for org %s", course.id, organization_id)

    db.flush()
    return len(courses), last_id


def seed_mock_course(
    db: Session,
    *,
    organization_id: UUID,
    user_id: UUID,
) -> Tuple[HatchCourse, HatchModule, bool]:
    """
    Replace any existing mock course for the org, then create a fresh published course.

    Returns (course, module, replaced_existing).
    """
    removed, _ = delete_mock_courses(db, organization_id)
    replaced = removed > 0

    course = HatchCourse(
        organization_id=organization_id,
        title=MOCK_COURSE_TITLE,
        description=(
            "Dev mock — canonical Hatch module flow for home solar price objections. "
            "Safe to delete via DELETE /api/hatch/dev/mock-course."
        ),
        library_audience="experienced",
        status="published",
        version="mock-1",
        content_version=1,
        goal="Canonical five-step module QA (no LLM).",
        outcomes=[
            "Demonstrate learn → observe → drill → practice placeholder → certify.",
            MOCK_COURSE_METADATA,
        ],
        is_active=True,
        created_by=user_id,
        published_at=datetime.now(timezone.utc),
    )
    db.add(course)
    db.flush()

    module_meta = {
        **MOCK_COURSE_METADATA,
        "creation_brief": "Mock canonical flow — solar price objections",
        "pedagogy": "sales_ramp",
    }
    module = HatchModule(
        course_id=course.id,
        title=MOCK_MODULE_TITLE,
        description=(
            "Practice handling 'too expensive' on home solar calls using acknowledge, "
            "ask, reframe — then voice certification with Lena."
        ),
        order_index=1,
        is_required=True,
        has_milestone_call=False,
        has_assessment_quiz=False,
        block_flow=list(MOCK_BLOCK_FLOW),
        archetype=None,
        module_metadata=module_meta,
        objectives=[
            "Diagnose what 'too expensive' refers to",
            "Run acknowledge → ask → reframe on price",
            "Pass voice certification without early discounting",
        ],
        certification_gate={"voice_assessment": True},
        estimated_minutes=25,
        status="ready",
    )
    db.add(module)
    db.flush()

    flow = mock_blocks()
    assert len(flow) == len(MOCK_BLOCK_FLOW), "fixture block count must match block_flow"
    for idx, (block_type, title, content) in enumerate(flow):
        assert block_type == MOCK_BLOCK_FLOW[idx], "fixture order must match MOCK_BLOCK_FLOW"
        block = HatchModuleContentBlock(
            module_id=module.id,
            block_type=block_type,
            order_index=idx + 1,
            title=clamp_hatch_block_title(title),
            content=content,
            provenance="mock_seed",
            critical=block_type in ("module_assessment", "knowledge_check"),
            required=True,
        )
        db.add(block)

    db.flush()

    learning = HatchLearningData(db)
    learning.try_create_enrollment(
        user_id=user_id,
        organization_id=organization_id,
        course_id=course.id,
        course_version=course.version,
    )

    logger.info(
        "Seeded mock course %s module %s for org %s (replaced=%s)",
        course.id,
        module.id,
        organization_id,
        replaced,
    )
    return course, module, replaced
