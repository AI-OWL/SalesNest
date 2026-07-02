"""Tests for backend org-admin provisioning."""

from __future__ import annotations

import uuid
from unittest.mock import MagicMock, patch

import pytest

from app.features.org_provision.service import provision_org_admin
from app.models import Organization, Profile


@pytest.fixture
def db_session():
    db = MagicMock()
    db.flush = MagicMock()
    db.add = MagicMock(side_effect=lambda obj: setattr(obj, "id", getattr(obj, "id", uuid.uuid4())))
    return db


def test_provision_org_admin_happy_path(db_session):
    org_id = uuid.uuid4()
    user_id = uuid.uuid4()

    def add_side_effect(obj):
        if isinstance(obj, Organization) and getattr(obj, "id", None) is None:
            obj.id = org_id

    db_session.add.side_effect = add_side_effect
    db_session.query.return_value.filter.return_value.first.return_value = None

    with (
        patch(
            "app.features.org_provision.service._assert_email_available_for_provision",
        ),
        patch(
            "app.features.org_provision.service.provision_invited_auth_user",
            return_value=(str(user_id), "TempPass123!"),
        ),
        patch(
            "app.features.org_provision.service.send_org_admin_welcome_email",
            return_value=None,
        ),
        patch("app.features.org_provision.service.settings") as mock_settings,
    ):
        mock_settings.RESEND_API_KEY = "re_test"
        mock_settings.FRONTEND_URL = "http://localhost:3000"

        result = provision_org_admin(
            db_session,
            email="admin@acme.com",
            org_name="Acme Corp",
            admin_name="Jane Admin",
        )

    assert result.email == "admin@acme.com"
    assert result.organization_name == "Acme Corp"
    assert result.user_id == user_id
    assert result.email_sent is True
    assert "/auth/login" in result.login_url
    assert "redirect=%2Fonboarding%2Fteam" in result.login_url


def test_provision_org_admin_rejects_unavailable_auth(db_session):
    with (
        patch(
            "app.features.org_provision.service._assert_email_available_for_provision",
        ),
        patch(
            "app.features.org_provision.service.provision_invited_auth_user",
            return_value=(None, None),
        ),
    ):
        with pytest.raises(ValueError, match="Could not provision auth account"):
            provision_org_admin(db_session, email="taken@acme.com", org_name="Acme")


def test_provision_org_admin_blocks_existing_org_member(db_session):
    db_session.query.return_value.filter.return_value.first.return_value = Profile(
        id=uuid.uuid4(),
        email="admin@acme.com",
        organization_id=uuid.uuid4(),
    )

    with pytest.raises(ValueError, match="already linked"):
        from app.features.org_provision.service import _assert_email_available_for_provision

        _assert_email_available_for_provision(db_session, "admin@acme.com")
