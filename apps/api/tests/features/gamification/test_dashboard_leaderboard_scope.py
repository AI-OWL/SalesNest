"""Training dashboard leaderboard scope vs gamification rank."""

from unittest.mock import MagicMock, patch
from uuid import uuid4

from app.features.auth.context import AuthContext
from app.features.gamification.dto import GamificationSummary
from app.features.gamification.user_summary import (
    leaderboard_org_id_for_auth,
    rank_for_org_context,
    summary_for_auth,
)


def _base_summary(user_id: str, rank: int = 42) -> GamificationSummary:
    return GamificationSummary(
        user_id=user_id,
        xp_total=100,
        level=2,
        xp_in_level=0,
        xp_to_next=100,
        streak_current=1,
        streak_longest=1,
        total_sessions=3,
        average_score=80,
        best_score=90,
        rank=rank,
        streak_week_days=[False] * 7,
        streak_ends_at="2026-01-01T00:00:00+00:00",
        streak_was_reset=False,
    )


def test_leaderboard_org_scope_for_salesrep_only():
    org_id = uuid4()
    rep = AuthContext(
        user_id=uuid4(),
        org_id=org_id,
        role="salesrep",
        email="rep@example.com",
        profile=MagicMock(),
    )
    admin = AuthContext(
        user_id=uuid4(),
        org_id=org_id,
        role="admin",
        email="admin@example.com",
        profile=MagicMock(),
    )

    assert leaderboard_org_id_for_auth(rep) == str(org_id)
    assert leaderboard_org_id_for_auth(admin) is None


@patch("app.features.gamification.user_summary.GamificationData")
@patch("app.features.gamification.user_summary.build_gamification_summary")
def test_summary_for_auth_keeps_global_rank_when_not_on_roster(mock_build, mock_data_cls):
    user_id = uuid4()
    org_id = uuid4()
    auth = AuthContext(
        user_id=user_id,
        org_id=org_id,
        role="salesrep",
        email="rep@example.com",
        profile=MagicMock(),
    )
    mock_build.return_value = _base_summary(str(user_id), rank=42)
    mock_data_cls.return_value.get_user_team_rank_by_xp.return_value = None
    mock_data_cls.return_value.get_user_rank_by_xp.return_value = 42

    summary = summary_for_auth(auth)

    assert summary.rank == 42


@patch("app.features.gamification.user_summary.GamificationData")
@patch("app.features.gamification.user_summary.build_gamification_summary")
def test_summary_for_auth_uses_team_rank_when_on_roster(mock_build, mock_data_cls):
    user_id = uuid4()
    org_id = uuid4()
    auth = AuthContext(
        user_id=user_id,
        org_id=org_id,
        role="salesrep",
        email="rep@example.com",
        profile=MagicMock(),
    )
    mock_build.return_value = _base_summary(str(user_id), rank=42)
    mock_data_cls.return_value.get_user_team_rank_by_xp.return_value = 3

    summary = summary_for_auth(auth)

    assert summary.rank == 3


@patch("app.features.gamification.user_summary.GamificationData")
def test_rank_for_org_context_uses_team_rank_for_roster_rep(mock_data_cls):
    data = mock_data_cls.return_value
    data.get_user_rank_by_xp.return_value = 99
    data.get_user_team_rank_by_xp.return_value = 4

    assert rank_for_org_context("user-1", "org-1") == 4
    data.get_user_team_rank_by_xp.assert_called_once_with("user-1", "org-1")


@patch("app.features.gamification.user_summary.GamificationData")
def test_rank_for_org_context_falls_back_to_global_when_not_on_roster(mock_data_cls):
    data = mock_data_cls.return_value
    data.get_user_rank_by_xp.return_value = 99
    data.get_user_team_rank_by_xp.return_value = None

    assert rank_for_org_context("user-1", "org-1") == 99


@patch("app.features.gamification.user_summary.GamificationData")
def test_rank_for_org_context_global_without_org(mock_data_cls):
    mock_data_cls.return_value.get_user_rank_by_xp.return_value = 12

    assert rank_for_org_context("user-1", None) == 12
    mock_data_cls.return_value.get_user_team_rank_by_xp.assert_not_called()
