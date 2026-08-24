"""Unit tests for range-scoped workspace KPI computation."""

from __future__ import annotations

from datetime import date, datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

from app.features.hatch_admin.analytics_range import AnalyticsWindow
from app.features.hatch_admin.monitoring_service import (
    _avg_completion_as_of,
    _compute_workspace_kpis,
    _count_enrolled_in_window,
    _count_graduated_in_window,
    _count_practice_sessions_in_window,
    _OrgMonitoringBundle,
    _prior_analytics_window,
)


def _profile(role: str = "salesrep"):
    return SimpleNamespace(role=role, full_name="Test Rep", email="rep@example.com")


def _enrollment(
    *,
    enrolled_at: datetime,
    graduated_at: datetime | None = None,
    course_id=None,
    status: str = "enrolled",
):
    return SimpleNamespace(
        id=uuid4(),
        user_id=uuid4(),
        course_id=course_id or uuid4(),
        enrolled_at=enrolled_at,
        graduated_at=graduated_at,
        status=status,
    )


def _progress(
    *, module_id, status="completed", completed_at=None, started_at=None, updated_at=None
):
    return SimpleNamespace(
        module_id=module_id,
        status=status,
        completed_at=completed_at,
        started_at=started_at,
        updated_at=updated_at,
    )


def test_prior_analytics_window_matches_current_span():
    current = AnalyticsWindow(start=date(2026, 6, 8), end=date(2026, 6, 14), days=7)
    prior = _prior_analytics_window(current)
    assert prior.days == 7
    assert prior.start == date(2026, 6, 1)
    assert prior.end == date(2026, 6, 7)


def test_count_enrolled_and_graduated_in_window():
    course_id = uuid4()
    window = AnalyticsWindow(start=date(2026, 6, 1), end=date(2026, 6, 30), days=30)
    e1 = _enrollment(
        enrolled_at=datetime(2026, 6, 5, tzinfo=timezone.utc),
        graduated_at=datetime(2026, 6, 20, tzinfo=timezone.utc),
        course_id=course_id,
    )
    e2 = _enrollment(
        enrolled_at=datetime(2026, 5, 1, tzinfo=timezone.utc),
        course_id=course_id,
    )
    bundle = _OrgMonitoringBundle(
        enrollments=[e1, e2],
        profiles_by_user={e1.user_id: _profile(), e2.user_id: _profile()},
        modules_by_course={},
        progress_by_enrollment={},
        resolved_email_by_user={},
        course_title_by_id={},
    )

    assert _count_enrolled_in_window(bundle, None, window) == 1
    assert _count_graduated_in_window(bundle, None, window) == 1


def test_avg_completion_as_of_uses_modules_completed_by_date():
    course_id = uuid4()
    module_a = uuid4()
    module_b = uuid4()
    enrollment = _enrollment(
        enrolled_at=datetime(2026, 5, 1, tzinfo=timezone.utc),
        course_id=course_id,
    )
    bundle = _OrgMonitoringBundle(
        enrollments=[enrollment],
        profiles_by_user={enrollment.user_id: _profile()},
        modules_by_course={
            course_id: [
                SimpleNamespace(id=module_a),
                SimpleNamespace(id=module_b),
            ]
        },
        progress_by_enrollment={
            enrollment.id: [
                _progress(
                    module_id=module_a,
                    completed_at=datetime(2026, 6, 5, tzinfo=timezone.utc),
                ),
                _progress(
                    module_id=module_b,
                    completed_at=datetime(2026, 6, 20, tzinfo=timezone.utc),
                ),
            ]
        },
        resolved_email_by_user={},
        course_title_by_id={},
    )

    assert _avg_completion_as_of(bundle, None, date(2026, 6, 10)) == 50.0
    assert _avg_completion_as_of(bundle, None, date(2026, 6, 25)) == 100.0


def test_count_practice_sessions_in_window():
    course_id = uuid4()
    module_id = uuid4()
    enrollment = _enrollment(
        enrolled_at=datetime(2026, 5, 1, tzinfo=timezone.utc),
        course_id=course_id,
    )
    window = AnalyticsWindow(start=date(2026, 6, 1), end=date(2026, 6, 30), days=30)
    bundle = _OrgMonitoringBundle(
        enrollments=[enrollment],
        profiles_by_user={enrollment.user_id: _profile()},
        modules_by_course={course_id: [SimpleNamespace(id=module_id)]},
        progress_by_enrollment={
            enrollment.id: [
                _progress(
                    module_id=module_id,
                    status="in_progress",
                    started_at=datetime(2026, 6, 10, tzinfo=timezone.utc),
                )
            ]
        },
        resolved_email_by_user={},
        course_title_by_id={},
    )

    assert _count_practice_sessions_in_window(bundle, None, window) == 1


class _FakeQuery:
    def __init__(self, count: int):
        self._count = count

    def filter(self, *args, **kwargs):
        return self

    def scalar(self):
        return self._count


class _FakeDb:
    def __init__(self, count: int = 0):
        self._count = count

    def query(self, *args, **kwargs):
        return _FakeQuery(self._count)


def test_compute_workspace_kpis_returns_deltas():
    course_id = uuid4()
    module_id = uuid4()
    current_enrollment = _enrollment(
        enrolled_at=datetime(2026, 6, 10, tzinfo=timezone.utc),
        course_id=course_id,
    )
    existing_graduate = _enrollment(
        enrolled_at=datetime(2026, 5, 10, tzinfo=timezone.utc),
        graduated_at=datetime(2026, 5, 30, tzinfo=timezone.utc),
        course_id=course_id,
        status="graduated",
    )
    bundle = _OrgMonitoringBundle(
        enrollments=[current_enrollment, existing_graduate],
        profiles_by_user={
            current_enrollment.user_id: _profile(),
            existing_graduate.user_id: _profile(),
        },
        modules_by_course={course_id: [SimpleNamespace(id=module_id)]},
        progress_by_enrollment={
            current_enrollment.id: [
                _progress(
                    module_id=module_id,
                    completed_at=datetime(2026, 6, 12, tzinfo=timezone.utc),
                )
            ]
        },
        resolved_email_by_user={},
        course_title_by_id={},
    )
    window = AnalyticsWindow(start=date(2026, 6, 8), end=date(2026, 6, 14), days=7)
    kpis = _compute_workspace_kpis(_FakeDb(), bundle, window, None)

    assert kpis.enrolled == 2
    assert kpis.graduated == 1
    assert kpis.sessions == 1
    assert kpis.avg_completion == 50.0
    assert kpis.enrolled_delta is None
    assert kpis.graduated_delta is None
    assert kpis.sessions_delta == 1.0
