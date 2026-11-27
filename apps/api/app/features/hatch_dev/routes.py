"""Dev-only Hatch routes — hidden unless ENABLE_MOCK_COURSE_SEED is set."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.config import settings
from app.database import get_db_session
from app.features.auth.context import AuthContext, require_admin
from app.features.hatch_dev.schemas import MockCourseDeleteResponse, MockCourseSeedResponse
from app.features.hatch_dev.service import delete_mock_courses, seed_mock_course

router = APIRouter()


def _mock_seed_enabled() -> bool:
    return bool(getattr(settings, "ENABLE_MOCK_COURSE_SEED", False))


def _gate_mock(auth: AuthContext) -> AuthContext:
    if not _mock_seed_enabled():
        raise HTTPException(status_code=404, detail="Not found")
    if not auth.is_admin:
        raise HTTPException(status_code=404, detail="Not found")
    if not auth.org_id:
        raise HTTPException(status_code=404, detail="Not found")
    return auth


@router.post("/mock-course", response_model=MockCourseSeedResponse)
def create_mock_course(
    auth: AuthContext = Depends(require_admin()),
):
    auth = _gate_mock(auth)
    with get_db_session() as db:
        course, module, replaced = seed_mock_course(
            db,
            organization_id=auth.org_id,
            user_id=auth.user_id,
        )
        db.commit()
        return MockCourseSeedResponse(
            course_id=course.id,
            module_ids=[module.id],
            block_flow=list(module.block_flow or []),
            replaced_existing=replaced,
        )


@router.delete("/mock-course", response_model=MockCourseDeleteResponse)
def remove_mock_course(
    auth: AuthContext = Depends(require_admin()),
):
    auth = _gate_mock(auth)
    with get_db_session() as db:
        count, last_id = delete_mock_courses(db, organization_id=auth.org_id)
        db.commit()
        return MockCourseDeleteResponse(
            deleted=count > 0,
            course_id=last_id,
            courses_removed=count,
        )
