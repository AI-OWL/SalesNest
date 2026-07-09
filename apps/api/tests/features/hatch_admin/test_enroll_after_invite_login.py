"""Course assignment after invited reps log in without the invite link."""

from __future__ import annotations

import uuid
from unittest.mock import MagicMock, patch

from app.features.hatch_admin.service import HatchAdminService
from app.models import HatchCourse, HatchEnrollment, Profile


def _course(org_id: uuid.UUID) -> HatchCourse:
    return HatchCourse(
        id=uuid.uuid4(),
        organization_id=org_id,
        title="Ramp 101",
        status="published",
        version=1,
    )


def _rep(profile_id: uuid.UUID, org_id: uuid.UUID | None, email: str) -> Profile:
    return Profile(
        id=profile_id,
        email=email,
        full_name="Isaiah Rep",
        role="salesrep",
        organization_id=org_id,
        account_type="team",
        onboarding_path="team",
    )


def _db_with_course_and_rep(course: HatchCourse, rep: Profile) -> MagicMock:
    db = MagicMock()

    def query_side_effect(model):
        if model is HatchCourse:
            q = MagicMock()
            q.filter.return_value.first.return_value = course
            return q
        if model is Profile:
            q = MagicMock()
            q.filter.return_value.first.return_value = rep
            return q
        q = MagicMock()
        q.filter.return_value.order_by.return_value.all.return_value = []
        q.filter.return_value.update.return_value = None
        return q

    db.query.side_effect = query_side_effect
    db.add = MagicMock()
    db.flush = MagicMock()
    return db


@patch("app.features.invitations.service.auto_accept_pending_email_invite_for_user")
@patch("app.features.invitations.service.sync_pending_invites_for_joined_members")
@patch("app.features.hatch_admin.service.get_db_session")
def test_enroll_syncs_pending_invites_before_assigning(
    mock_db_session,
    mock_sync,
    _mock_auto_accept,
):
    org_id = uuid.uuid4()
    rep_id = uuid.uuid4()
    course = _course(org_id)
    rep = _rep(rep_id, org_id, "isaiah@example.com")

    db = _db_with_course_and_rep(course, rep)
    mock_db_session.return_value.__enter__.return_value = db
    mock_sync.return_value = 1

    service = HatchAdminService()
    out = service.enroll_profiles_in_hatch_course(org_id, course.id, [rep_id])

    assert out is not None
    assert out["course_title"] == "Ramp 101"
    mock_sync.assert_called_once_with(db, org_id)
    enrolled = [r for r in out["results"] if r["outcome"] == "enrolled"]
    assert len(enrolled) == 1
    assert enrolled[0]["profile_id"] == str(rep_id)


@patch(
    "app.features.settings.profile_email.resolve_profile_email", return_value="isaiah@example.com"
)
@patch(
    "app.features.invitations.service.auto_accept_pending_email_invite_for_user", return_value=True
)
@patch("app.features.invitations.service.sync_pending_invites_for_joined_members", return_value=0)
@patch("app.features.hatch_admin.service.get_db_session")
def test_enroll_auto_accepts_rep_not_yet_in_org(
    mock_db_session,
    _mock_sync,
    mock_auto_accept,
    _mock_email,
):
    org_id = uuid.uuid4()
    rep_id = uuid.uuid4()
    course = _course(org_id)
    pending_rep = _rep(rep_id, None, "isaiah@example.com")
    joined_rep = _rep(rep_id, org_id, "isaiah@example.com")

    db = MagicMock()
    mock_db_session.return_value.__enter__.return_value = db

    profile_lookups = iter([None, pending_rep, joined_rep])

    def query_side_effect(model):
        if model is HatchCourse:
            q = MagicMock()
            q.filter.return_value.first.return_value = course
            return q
        if model is Profile:
            q = MagicMock()
            q.filter.return_value.first.side_effect = lambda: next(profile_lookups)
            return q
        q = MagicMock()
        q.filter.return_value.order_by.return_value.all.return_value = []
        q.filter.return_value.update.return_value = None
        return q

    db.query.side_effect = query_side_effect
    db.add = MagicMock()
    db.flush = MagicMock()

    service = HatchAdminService()
    out = service.enroll_profiles_in_hatch_course(org_id, course.id, [rep_id])

    assert out is not None
    mock_auto_accept.assert_called_once()
    enrolled = [r for r in out["results"] if r["outcome"] == "enrolled"]
    assert len(enrolled) == 1
