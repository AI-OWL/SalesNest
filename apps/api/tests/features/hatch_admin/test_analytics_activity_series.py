"""Unit tests for real analytics series helpers (study time / login / progress status)."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

from app.features.hatch_admin.analytics_range import AnalyticsWindow
from app.features.hatch_admin.monitoring_service import (
    _compute_progress_status_over_time,
    _hour_slot,
    _OrgMonitoringBundle,
    _session_duration_seconds,
)


def test_hour_slot_buckets():
    assert _hour_slot(7) == 0
    assert _hour_slot(10) == 1
    assert _hour_slot(13) == 2
    assert _hour_slot(16) == 3
    assert _hour_slot(19) == 4
    assert _hour_slot(22) == 5


def test_session_duration_prefers_explicit_seconds():
    row = SimpleNamespace(
        duration_seconds=120,
        started_at=datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc),
        completed_at=datetime(2026, 1, 1, 12, 30, tzinfo=timezone.utc),
        created_at=datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc),
    )
    assert _session_duration_seconds(row) == 120


def test_progress_status_over_time_uses_started_and_completed():
    course_id = uuid4()
    enrollment_id = uuid4()
    module_id = uuid4()
    user_id = uuid4()
    day0 = date(2026, 3, 1)
    window = AnalyticsWindow(
        start=day0,
        end=day0 + timedelta(days=2),
        days=3,
    )
    enrollment = SimpleNamespace(
        id=enrollment_id,
        user_id=user_id,
        course_id=course_id,
    )
    profile = SimpleNamespace(role="salesrep", full_name="Rep", email="r@x.com")
    module = SimpleNamespace(id=module_id, course_id=course_id, title="M1")
    progress = SimpleNamespace(
        module_id=module_id,
        started_at=datetime(2026, 3, 1, 10, 0, tzinfo=timezone.utc),
        completed_at=datetime(2026, 3, 2, 15, 0, tzinfo=timezone.utc),
        status="completed",
    )
    bundle = _OrgMonitoringBundle(
        enrollments=[enrollment],
        profiles_by_user={user_id: profile},
        modules_by_course={course_id: [module]},
        progress_by_enrollment={enrollment_id: [progress]},
        resolved_email_by_user={},
    )
    points = _compute_progress_status_over_time(bundle, None, window)
    assert len(points) == 3
    # Day 0: started only → active
    assert points[0].done == 0 and points[0].active == 1 and points[0].pending == 0
    # Day 1: completed → done
    assert points[1].done == 1 and points[1].active == 0 and points[1].pending == 0
    assert points[2].done == 1
