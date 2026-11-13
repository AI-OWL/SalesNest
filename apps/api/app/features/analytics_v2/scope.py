"""Server-side role scoping for analytics v2. Fail closed on cross-tenant access."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Optional, Sequence
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.auth.context import AuthContext
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.teams import Team, TeamMember

ScopeType = Literal["self", "rep", "team", "location", "portfolio"]


@dataclass(frozen=True)
class AnalyticsScope:
    org_id: UUID
    viewer_user_id: UUID
    role: str
    scope_type: ScopeType
    # When scope_type is rep/team, the target id. For location/portfolio, org unit ids.
    target_id: Optional[UUID]
    allowed_user_ids: Optional[frozenset[UUID]]
    # None = all reps in org_id (admin location / owner unit). Empty frozenset = none.


def _is_rep(role: str) -> bool:
    return role == "salesrep"


def _is_admin_or_owner(role: str) -> bool:
    return role in {"admin", "owner", "salesnest-admin"}


def resolve_scope(
    db: Session,
    auth: AuthContext,
    *,
    scope_type: ScopeType = "location",
    scope_id: Optional[UUID] = None,
) -> AnalyticsScope:
    if auth.org_id is None or auth.user_id is None:
        raise PermissionError("Organization context required")

    org_id = auth.org_id
    role = auth.role or "salesrep"

    # Reps: always self; ignore requested peer scope.
    if _is_rep(role):
        return AnalyticsScope(
            org_id=org_id,
            viewer_user_id=auth.user_id,
            role=role,
            scope_type="self",
            target_id=auth.user_id,
            allowed_user_ids=frozenset({auth.user_id}),
        )

    if not _is_admin_or_owner(role):
        raise PermissionError("Not allowed to view analytics")

    if scope_type in {"self", "rep"}:
        target = scope_id or auth.user_id
        if not _user_in_org(db, org_id, target):
            raise PermissionError("Rep not found")
        return AnalyticsScope(
            org_id=org_id,
            viewer_user_id=auth.user_id,
            role=role,
            scope_type="rep" if scope_type == "rep" else "self",
            target_id=target,
            allowed_user_ids=frozenset({target}),
        )

    if scope_type == "team":
        if scope_id is None:
            raise ValueError("team scope requires scope_id")
        member_ids = _team_member_ids(db, org_id, scope_id)
        if member_ids is None:
            raise PermissionError("Team not found")
        return AnalyticsScope(
            org_id=org_id,
            viewer_user_id=auth.user_id,
            role=role,
            scope_type="team",
            target_id=scope_id,
            allowed_user_ids=frozenset(member_ids),
        )

    if scope_type == "portfolio":
        if role not in {"owner", "salesnest-admin"}:
            raise PermissionError("Portfolio scope requires owner")
        # Owner active unit still scopes queries to auth.org_id; portfolio comparison
        # endpoints must pass explicit unit ids separately.
        return AnalyticsScope(
            org_id=org_id,
            viewer_user_id=auth.user_id,
            role=role,
            scope_type="portfolio",
            target_id=None,
            allowed_user_ids=None,
        )

    # location (default for admin/owner unit)
    return AnalyticsScope(
        org_id=org_id,
        viewer_user_id=auth.user_id,
        role=role,
        scope_type="location",
        target_id=org_id,
        allowed_user_ids=None,
    )


def assert_can_view_rep(scope: AnalyticsScope, rep_id: UUID) -> None:
    if scope.allowed_user_ids is not None and rep_id not in scope.allowed_user_ids:
        raise PermissionError("Rep not found")


def list_scoped_rep_ids(db: Session, scope: AnalyticsScope) -> list[UUID]:
    if scope.allowed_user_ids is not None:
        return sorted(scope.allowed_user_ids, key=str)
    rows = (
        db.query(Profile.id)
        .filter(
            Profile.organization_id == scope.org_id,
            Profile.role == "salesrep",
        )
        .all()
    )
    return [r[0] for r in rows]


def _user_in_org(db: Session, org_id: UUID, user_id: UUID) -> bool:
    row = (
        db.query(Profile.id)
        .filter(Profile.id == user_id, Profile.organization_id == org_id)
        .first()
    )
    return row is not None


def _team_member_ids(db: Session, org_id: UUID, team_id: UUID) -> Optional[Sequence[UUID]]:
    team = (
        db.query(Team)
        .filter(Team.id == team_id, Team.organization_id == org_id, Team.archived_at.is_(None))
        .first()
    )
    if team is None:
        return None
    rows = (
        db.query(TeamMember.user_id)
        .filter(TeamMember.team_id == team_id, TeamMember.removed_at.is_(None))
        .all()
    )
    return [r[0] for r in rows]


def load_org(db: Session, org_id: UUID) -> Organization:
    org = db.get(Organization, org_id)
    if org is None:
        raise ValueError("Organization not found")
    return org
