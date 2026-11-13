"""Unit tests for analytics_v2 scope helpers (no DB)."""

from uuid import uuid4

import pytest

from app.features.analytics_v2.scope import AnalyticsScope, assert_can_view_rep


def test_assert_can_view_rep_self_only():
    me = uuid4()
    other = uuid4()
    scope = AnalyticsScope(
        org_id=uuid4(),
        viewer_user_id=me,
        role="salesrep",
        scope_type="self",
        target_id=me,
        allowed_user_ids=frozenset({me}),
    )
    assert_can_view_rep(scope, me)
    with pytest.raises(PermissionError):
        assert_can_view_rep(scope, other)


def test_location_scope_allows_any_when_unrestricted():
    scope = AnalyticsScope(
        org_id=uuid4(),
        viewer_user_id=uuid4(),
        role="admin",
        scope_type="location",
        target_id=None,
        allowed_user_ids=None,
    )
    assert_can_view_rep(scope, uuid4())
