"""Leaderboard cohort resolution — assigned draft courses are valid."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

from app.features.hatch_leaderboard.service import pick_leaderboard_enrollment


def _enr(*, status: str, course_status: str, hours_ago: int = 0):
    now = datetime.now(timezone.utc)
    return SimpleNamespace(
        status=status,
        updated_at=now - timedelta(hours=hours_ago),
        created_at=now - timedelta(hours=hours_ago + 1),
        course=SimpleNamespace(status=course_status),
        id=uuid4(),
    )


def test_pick_prefers_in_progress_draft_over_published_enrolled():
    draft = _enr(status="in_progress", course_status="draft", hours_ago=1)
    published = _enr(status="enrolled", course_status="published", hours_ago=0)
    picked = pick_leaderboard_enrollment([published, draft])
    assert picked is draft


def test_pick_uses_assigned_draft_when_nothing_is_published():
    draft = _enr(status="in_progress", course_status="draft")
    picked = pick_leaderboard_enrollment([draft])
    assert picked is draft
    assert picked.course.status == "draft"


def test_pick_skips_archived_when_a_live_course_exists():
    archived = _enr(status="in_progress", course_status="archived", hours_ago=0)
    draft = _enr(status="enrolled", course_status="draft", hours_ago=10)
    picked = pick_leaderboard_enrollment([archived, draft])
    assert picked is draft


def test_pick_falls_back_to_archived_if_that_is_all_they_have():
    archived = _enr(status="completed", course_status="archived")
    picked = pick_leaderboard_enrollment([archived])
    assert picked is archived


def test_pick_empty():
    assert pick_leaderboard_enrollment([]) is None
