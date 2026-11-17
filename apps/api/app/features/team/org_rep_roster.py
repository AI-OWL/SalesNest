"""
Org team roster scope — sales reps the admin invited and who accepted (or joined via team link).

Used by leaderboards, team settings, and peer views so portals never show global/unscoped reps.
"""

from __future__ import annotations

from typing import Optional, Set
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import and_, exists, func, or_
from sqlalchemy.orm import Query, Session

from app.features.auth.role_model import (
    LEGACY_ADMIN_ROLES,
    LEGACY_OWNER_ROLES,
    LEGACY_REP_ROLES,
    is_admin_role,
    normalize_role,
)
from app.models import Profile, TeamInvitation

# Staff roles for org roster SQL (owners + dealership admins, including legacy labels).
_ORG_STAFF_ROLES = frozenset(LEGACY_OWNER_ROLES | LEGACY_ADMIN_ROLES)

# SQL role token normalization (spaces / hyphen / underscore) — mirrors normalize_role().
_COLLAPSED_ROLE = func.lower(
    func.replace(
        func.replace(func.replace(func.trim(Profile.role), " ", ""), "-", ""),
        "_",
        "",
    )
)
_TRIMMED_ROLE = func.lower(func.trim(Profile.role))


def org_sales_rep_role_clause():
    """Sales-rep profiles in SQL, aligned with Members roster + normalize_role()."""
    return or_(
        _COLLAPSED_ROLE.in_(tuple(LEGACY_REP_ROLES)),
        _TRIMMED_ROLE.in_(("sales rep",)),
    )


def org_sales_rep_clause(org_id: UUID):
    return and_(Profile.organization_id == org_id, org_sales_rep_role_clause())


def invited_accepted_rep_clause(org_id: UUID):
    """SQLAlchemy filter: salesrep in org with accepted invite or team onboarding markers."""
    return and_(
        Profile.organization_id == org_id,
        org_sales_rep_role_clause(),
        or_(
            exists().where(
                and_(
                    TeamInvitation.accepted_by_id == Profile.id,
                    TeamInvitation.organization_id == org_id,
                    TeamInvitation.status == "accepted",
                    TeamInvitation.accepted_by_id.isnot(None),
                )
            ),
            Profile.onboarding_path == "team",
            Profile.account_type == "team",
        ),
    )


def org_team_roster_clause(org_id: UUID):
    """Admins plus sales reps in the org (team portal roster + course assignment)."""
    return and_(
        Profile.organization_id == org_id,
        or_(
            func.lower(func.trim(Profile.role)).in_(_ORG_STAFF_ROLES),
            org_sales_rep_role_clause(),
        ),
    )


def apply_invited_accepted_rep_filter(query: Query, org_id: UUID) -> Query:
    return query.filter(invited_accepted_rep_clause(org_id))


def list_invited_accepted_rep_ids(db: Session, org_id: UUID) -> Set[UUID]:
    rows = db.query(Profile.id).filter(invited_accepted_rep_clause(org_id)).all()
    return {row[0] for row in rows}


def profile_is_invited_accepted_rep(db: Session, profile: Profile, org_id: UUID) -> bool:
    if profile.organization_id != org_id:
        return False
    if normalize_role(profile.role) != "salesrep":
        return False
    if profile.onboarding_path == "team" or profile.account_type == "team":
        return True
    hit = (
        db.query(TeamInvitation.id)
        .filter(
            TeamInvitation.organization_id == org_id,
            TeamInvitation.status == "accepted",
            TeamInvitation.accepted_by_id == profile.id,
        )
        .first()
    )
    return hit is not None


def assert_can_view_team_member(
    db: Session,
    *,
    viewer_id: UUID,
    target_id: UUID,
    org_id: Optional[UUID],
) -> Profile:
    """Raise 404 if target is outside viewer org team roster (reps: invited accepted only)."""
    if org_id is None:
        raise HTTPException(status_code=403, detail="Organization required")

    target = db.query(Profile).filter(Profile.id == target_id).first()
    if not target or target.organization_id != org_id:
        raise HTTPException(status_code=404, detail="Team member not found")

    if str(viewer_id) == str(target_id):
        return target

    if is_admin_role(target.role):
        return target

    if not profile_is_invited_accepted_rep(db, target, org_id):
        raise HTTPException(status_code=404, detail="Team member not found")

    return target
