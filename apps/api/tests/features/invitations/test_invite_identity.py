"""Invite names, display-name cleanup, and admin role protection."""

from __future__ import annotations

import uuid
from unittest.mock import MagicMock

import pytest

from app.features.invitations.invite_auth import (
    _display_name_from_email,
    compose_full_name,
    repair_profile_display_name,
    sync_invitee_profile_identity,
    validate_person_name,
)
from app.features.invitations.service import (
    _apply_invite_role,
    repair_workspace_admin_access,
)
from app.models import Profile


def test_email_display_name_drops_digits():
    assert _display_name_from_email("denaliharris18@salesnest.org") == "Denaliharris"


def test_validate_person_name_rejects_numbers():
    with pytest.raises(ValueError, match="cannot contain numbers"):
        validate_person_name("Denali18", "First name")
    assert validate_person_name("Denali", "First name") == "Denali"
    assert compose_full_name("Denali", "Harris") == "Denali Harris"


def test_sync_keeps_invited_first_and_last_name():
    profile = Profile(
        id=uuid.uuid4(),
        email="denaliharris18@salesnest.org",
        full_name="Denaliharris18",
        role="admin",
        onboarding_data={"first_name": "Denali", "last_name": "Harris"},
    )
    sync_invitee_profile_identity(
        profile,
        invite_email="denaliharris18@salesnest.org",
        jwt_email="denaliharris18@salesnest.org",
    )
    assert profile.full_name == "Denali Harris"


def test_repair_strips_digits_from_stored_name():
    profile = Profile(
        id=uuid.uuid4(),
        email="denaliharris18@salesnest.org",
        full_name="Denaliharris18",
        role="admin",
        onboarding_data={},
    )
    repair_profile_display_name(profile)
    assert profile.full_name == "Denaliharris"
    assert "1" not in profile.full_name


def test_salesrep_invite_does_not_demote_admin():
    profile = Profile(
        id=uuid.uuid4(),
        email="admin@example.com",
        full_name="Denali Harris",
        role="admin",
    )
    _apply_invite_role(profile, "salesrep")
    assert profile.role == "admin"


def test_workspace_creator_is_restored_to_admin():
    org_id = uuid.uuid4()
    profile = Profile(
        id=uuid.uuid4(),
        email="admin@example.com",
        full_name="Denali Harris",
        role="salesrep",
        organization_id=org_id,
        onboarding_completed=True,
        onboarding_path="team",
        onboarding_data={
            "organization_display_name": "Denali Motors",
            "team_size": 8,
            "rep_workspace_integrations_completed": True,
        },
    )
    db = MagicMock()
    repair_workspace_admin_access(db, profile)
    assert profile.role == "admin"


def test_invited_rep_stays_salesrep_when_org_has_admin():
    org_id = uuid.uuid4()
    profile = Profile(
        id=uuid.uuid4(),
        email="rep@example.com",
        full_name="Isaiah Rep",
        role="salesrep",
        organization_id=org_id,
        onboarding_completed=True,
        onboarding_path="team",
        onboarding_data={"rep_workspace_integrations_completed": True},
    )
    db = MagicMock()
    db.query.return_value.filter.return_value.count.return_value = 1
    repair_workspace_admin_access(db, profile)
    assert profile.role == "salesrep"
