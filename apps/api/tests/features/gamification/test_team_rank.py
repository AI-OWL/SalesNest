"""Team rank within org roster."""

from unittest.mock import MagicMock, patch
from uuid import uuid4

from app.features.gamification.data import GamificationData


def test_team_rank_invalid_org_returns_none():
    assert GamificationData().get_user_team_rank_by_xp(str(uuid4()), "not-a-uuid") is None


@patch("app.features.gamification.data.get_db_session")
@patch("app.features.gamification.data.profile_is_invited_accepted_rep", return_value=False)
def test_team_rank_not_on_roster_returns_none(_mock_roster, mock_session):
    db = MagicMock()
    mock_session.return_value.__enter__.return_value = db
    db.query.return_value.filter.return_value.first.return_value = MagicMock()

    org_id = str(uuid4())
    user_id = str(uuid4())
    assert GamificationData().get_user_team_rank_by_xp(user_id, org_id) is None


@patch("app.features.gamification.data.get_db_session")
@patch("app.features.gamification.data.profile_is_invited_accepted_rep", return_value=True)
def test_team_rank_counts_roster_members_above_user(_mock_roster, mock_session):
    db = MagicMock()
    mock_session.return_value.__enter__.return_value = db

    profile = MagicMock()
    profile.created_at = None
    gamification = MagicMock()
    gamification.xp_total = 100

    query = db.query.return_value
    filter_chain = query.filter.return_value
    filter_chain.first.side_effect = [profile, gamification]
    filter_chain.scalar.side_effect = [5, 2]  # sessions, higher-ranked count

    org_id = str(uuid4())
    user_id = str(uuid4())
    assert GamificationData().get_user_team_rank_by_xp(user_id, org_id) == 3
