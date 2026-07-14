"""Tests for invite acceptance when reps log in without the invite link."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest

from app.features.invitations.service import (
    _skip_onboarding_for_invited_salesrep,
    auto_accept_pending_email_invite_for_user,
    sync_pending_invites_for_joined_members,
)
from app.models import Profile, TeamInvitation


def _pending_invitation(
    *,
    org_id: uuid.UUID,
    email: str,
    token: str = "invite-token",
) -> TeamInvitation:
    return TeamInvitation(
        id=uuid.uuid4(),
        organization_id=org_id,
        invited_by_id=uuid.uuid4(),
        email=email,
        role="salesrep",
        status="pending",
        invite_token=token,
        invite_type="email",
        expires_at=datetime.now(timezone.utc) + timedelta(days=7),
    )


def _rep_profile(*, profile_id: uuid.UUID, email: str) -> Profile:
    return Profile(
        id=profile_id,
        email=email,
        full_name="Isaiah Rep",
        role="salesrep",
        organization_id=None,
        onboarding_data={"must_change_password": True},
    )


@patch("app.features.invitations.service.accept_invitation")
@patch("app.features.invitations.service._find_invitee_profile_by_email")
def test_sync_pending_invites_accepts_logged_in_rep_without_org(
    mock_find_profile,
    mock_accept,
):
    org_id = uuid.uuid4()
    rep_id = uuid.uuid4()
    email = "isaiah@example.com"
    invitation = _pending_invitation(org_id=org_id, email=email)
    rep = _rep_profile(profile_id=rep_id, email=email)

    db = MagicMock()
    db.query.return_value.filter.return_value.all.return_value = [invitation]
    mock_find_profile.return_value = rep
    mock_accept.return_value = {"success": True}

    updated = sync_pending_invites_for_joined_members(db, org_id)

    assert updated == 1
    mock_accept.assert_called_once_with(
        db, invitation.invite_token, rep_id, jwt_email=email, suppress_side_effects=True
    )
    db.flush.assert_called_once()


def test_skip_onboarding_marks_invited_salesrep_complete():
    """Invited reps must not be routed through admin/team onboarding."""
    profile = _rep_profile(profile_id=uuid.uuid4(), email="rep@example.com")
    profile.onboarding_completed = False
    profile.onboarding_data = {"must_change_password": True}

    _skip_onboarding_for_invited_salesrep(profile)

    assert profile.onboarding_completed is True
    assert profile.account_type == "team"
    assert profile.onboarding_path == "team"
    assert profile.onboarding_data["rep_workspace_integrations_completed"] is True
    assert profile.onboarding_data["must_change_password"] is True


@patch("app.features.invitations.service.accept_invitation")
@patch("app.features.invitations.service.find_pending_invite_for_email")
def test_auto_accept_pending_invite_on_login(mock_find_invite, mock_accept):
    org_id = uuid.uuid4()
    rep_id = uuid.uuid4()
    email = "isaiah@example.com"
    invitation = _pending_invitation(org_id=org_id, email=email)
    rep = _rep_profile(profile_id=rep_id, email=email)

    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = rep
    mock_find_invite.return_value = invitation
    mock_accept.return_value = {"success": True}

    accepted = auto_accept_pending_email_invite_for_user(
        db,
        rep_id,
        jwt_email=email,
        jwt_full_name="Isaiah Rep",
    )

    assert accepted is True
    mock_accept.assert_called_once_with(
        db,
        invitation.invite_token,
        rep_id,
        jwt_email=email,
        jwt_full_name="Isaiah Rep",
        suppress_side_effects=True,
    )


@patch("app.features.invitations.service.find_pending_invite_for_email")
def test_auto_accept_skips_when_rep_already_in_different_org(mock_find_invite):
    org_id = uuid.uuid4()
    other_org_id = uuid.uuid4()
    rep_id = uuid.uuid4()
    email = "isaiah@example.com"
    invitation = _pending_invitation(org_id=org_id, email=email)
    rep = _rep_profile(profile_id=rep_id, email=email)
    rep.organization_id = other_org_id

    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = rep
    mock_find_invite.return_value = invitation

    accepted = auto_accept_pending_email_invite_for_user(db, rep_id, jwt_email=email)

    assert accepted is False


@patch("app.features.invitations.service.accept_invitation", return_value={"success": True})
@patch("app.features.invitations.service.find_pending_invite_for_email")
def test_auto_accept_moves_rep_from_placeholder_org(mock_find_invite, mock_accept):
    from app.features.invitations.service import ONBOARDING_PLACEHOLDER_ORG_ID

    org_id = uuid.uuid4()
    rep_id = uuid.uuid4()
    email = "isaiah@example.com"
    invitation = _pending_invitation(org_id=org_id, email=email)
    rep = _rep_profile(profile_id=rep_id, email=email)
    rep.organization_id = ONBOARDING_PLACEHOLDER_ORG_ID

    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = rep
    mock_find_invite.return_value = invitation

    accepted = auto_accept_pending_email_invite_for_user(db, rep_id, jwt_email=email)

    assert accepted is True
    mock_accept.assert_called_once()
