"""POST /api/gamification/login summary wiring."""

from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.features.auth.context import AuthContext
from app.features.gamification import routes as gamification_routes
from app.features.gamification.dto import GamificationSummary


@pytest.mark.asyncio
async def test_register_login_uses_summary_for_auth():
    auth = AuthContext(
        user_id=uuid4(),
        org_id=None,
        role="salesrep",
        email="rep@example.com",
        profile=MagicMock(),
    )
    base_summary = GamificationSummary(
        user_id=str(auth.user_id),
        xp_total=0,
        level=1,
        xp_in_level=0,
        xp_to_next=100,
        streak_current=0,
        streak_longest=0,
        total_sessions=0,
        average_score=0,
        best_score=0,
        rank=1,
        streak_week_days=[False] * 7,
        streak_ends_at="2026-01-01T00:00:00+00:00",
        streak_was_reset=False,
    )

    with (
        patch.object(gamification_routes, "GamificationEngine") as engine_cls,
        patch.object(
            gamification_routes, "_summary_for_auth", return_value=base_summary
        ) as summary_fn,
    ):
        engine_cls.return_value.register_login.return_value = {"xp_awarded": 10}
        result = await gamification_routes.register_login(auth)

    summary_fn.assert_called_once_with(auth)
    assert result.xp_awarded == 10
