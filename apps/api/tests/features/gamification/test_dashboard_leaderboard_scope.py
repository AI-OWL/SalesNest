"""Training dashboard leaderboard scope vs gamification rank."""

from unittest.mock import MagicMock
from uuid import uuid4

from app.features.auth.context import AuthContext
from app.features.gamification.user_summary import leaderboard_org_id_for_auth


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
