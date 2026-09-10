from collections import defaultdict
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.features.owner_portfolio.people_readiness import _build_performance_trend
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.organizations import Organization


def _progress(*, score: float, completed_at: datetime) -> HatchModuleProgress:
    return HatchModuleProgress(
        id=uuid4(),
        enrollment_id=uuid4(),
        module_id=uuid4(),
        status="completed",
        assessment_quiz_score=score,
        completed_at=completed_at,
        updated_at=completed_at,
    )


def test_performance_trend_detects_declining_scores():
    now = datetime.now(timezone.utc)
    older = _progress(score=92, completed_at=now - timedelta(days=80))
    recent = _progress(score=38, completed_at=now - timedelta(days=5))
    trend = _build_performance_trend(
        "rep-1",
        {
            "name": "Declining Rep",
            "unit": Organization(id=uuid4(), name="Store A"),
            "progress_rows": [older, recent],
            "total_modules": 2,
        },
        defaultdict(list),
    )

    assert trend is not None
    assert trend.direction == "declining"
    assert trend.change <= -3
    assert trend.points[-1].quizScore < trend.points[0].quizScore
