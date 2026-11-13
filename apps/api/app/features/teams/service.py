"""Teams domain service — transactions, authz checks, derived metrics."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db_session
from app.features.auth.role_model import is_admin_role, normalize_role
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.profiles import Profile
from app.models.skills import Skill, SkillScore
from app.models.teams import (
    IdempotencyKey,
    Team,
    TeamAssignment,
    TeamAssignmentCompletion,
    TeamEvent,
    TeamMember,
)
from app.models.training_sessions import TrainingSession

from . import notifications as notif
from . import picker as picker_mod
from .constants import ASSIGNMENT_TYPES
from .schemas import (
    AdminTeamDetailOut,
    AssignmentCreateIn,
    AssignmentPatchIn,
    MembersAddIn,
    PerformanceMemberRow,
    PickerRepsResponse,
    PickerResolveResponse,
    RepPickerFilters,
    RepTeamDetailOut,
    SkillBreakdownRow,
    TeamAssignmentOut,
    TeamCreateIn,
    TeamListItemOut,
    TeamMemberOut,
    TeamPatchIn,
    TeamPerformanceOut,
)

logger = logging.getLogger(__name__)


class TeamNotFound(Exception):
    pass


class TeamConflict(Exception):
    pass


class TeamValidationError(Exception):
    pass


class TeamForbidden(Exception):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _normalize_name(name: str) -> str:
    return " ".join(name.strip().lower().split())


def require_staff(role: str) -> None:
    if not is_admin_role(role):
        raise TeamForbidden("Admin access required")


class TeamsService:
    def list_picker(
        self,
        org_id: UUID,
        role: str,
        filters: Optional[RepPickerFilters],
        *,
        sort: str,
        sort_dir: str,
        page: int,
        page_size: int,
    ) -> PickerRepsResponse:
        require_staff(role)
        with get_db_session() as db:
            items, total = picker_mod.list_reps(
                db, org_id, filters, sort=sort, sort_dir=sort_dir, page=page, page_size=page_size
            )
            return PickerRepsResponse(items=items, total=total, page=page, page_size=page_size)

    def resolve_picker(
        self, org_id: UUID, role: str, filters: Optional[RepPickerFilters]
    ) -> PickerResolveResponse:
        require_staff(role)
        with get_db_session() as db:
            return picker_mod.resolve_filter(db, org_id, filters)

    def create_team(
        self,
        org_id: UUID,
        user_id: UUID,
        role: str,
        payload: TeamCreateIn,
        *,
        idempotency_key: Optional[str] = None,
    ) -> AdminTeamDetailOut:
        require_staff(role)
        endpoint = "POST /teams"

        with get_db_session() as db:
            if idempotency_key:
                existing = (
                    db.query(IdempotencyKey)
                    .filter(
                        IdempotencyKey.key == idempotency_key,
                        IdempotencyKey.user_id == user_id,
                        IdempotencyKey.endpoint == endpoint,
                    )
                    .one_or_none()
                )
                if existing:
                    body = existing.response_body or {}
                    return AdminTeamDetailOut.model_validate(body)

            member_ids = self._resolve_member_ids(db, org_id, payload)
            if not member_ids:
                raise TeamValidationError("Add at least one rep to create this team")

            team = Team(
                organization_id=org_id,
                name=payload.name,
                name_normalized=_normalize_name(payload.name),
                description=payload.description,
                created_by=user_id,
                filter_snapshot=payload.filter_snapshot
                or (
                    payload.resolve_filter.model_dump(mode="json")
                    if payload.resolve_filter
                    else None
                ),
                version=1,
                created_at=_now(),
                updated_at=_now(),
            )
            db.add(team)
            try:
                db.flush()
            except IntegrityError as exc:
                raise TeamConflict("A team with this name already exists") from exc

            memberships: list[TeamMember] = []
            for mid in member_ids:
                m = TeamMember(
                    team_id=team.id,
                    user_id=mid,
                    added_by=user_id,
                    added_source=payload.added_source,
                    joined_team_at=_now(),
                )
                db.add(m)
                memberships.append(m)
            db.flush()

            assignments: list[TeamAssignment] = []
            for a in payload.assignments:
                if a.assignment_type not in ASSIGNMENT_TYPES:
                    raise TeamValidationError("Invalid assignment type")
                if a.assignment_type != "custom_task" and a.ref_id is None:
                    raise TeamValidationError("ref_id required for this assignment type")
                row = TeamAssignment(
                    team_id=team.id,
                    assignment_type=a.assignment_type,
                    ref_id=a.ref_id,
                    title=a.title.strip(),
                    note=a.note,
                    due_at=a.due_at,
                    assigned_by=user_id,
                    created_at=_now(),
                )
                db.add(row)
                assignments.append(row)
            db.flush()

            self._event(
                db,
                team.id,
                user_id,
                "team_created",
                {"member_count": len(memberships), "assignment_count": len(assignments)},
            )

            for m in memberships:
                notif.notify_team_added(
                    db,
                    user_id=m.user_id,
                    team_id=team.id,
                    team_name=team.name,
                    membership_id=m.id,
                    assignment_count=len(assignments),
                )

            detail = self._admin_detail(db, team)
            if idempotency_key:
                db.add(
                    IdempotencyKey(
                        key=idempotency_key,
                        user_id=user_id,
                        endpoint=endpoint,
                        response_status=200,
                        response_body=detail.model_dump(mode="json"),
                        created_at=_now(),
                    )
                )
            return detail

    def list_teams(self, org_id: UUID, user_id: UUID, role: str) -> list[TeamListItemOut]:
        with get_db_session() as db:
            if is_admin_role(role):
                teams = (
                    db.query(Team)
                    .filter(Team.organization_id == org_id)
                    .order_by(Team.updated_at.desc())
                    .all()
                )
            else:
                teams = (
                    db.query(Team)
                    .join(TeamMember, TeamMember.team_id == Team.id)
                    .filter(
                        Team.organization_id == org_id,
                        TeamMember.user_id == user_id,
                        TeamMember.removed_at.is_(None),
                        Team.archived_at.is_(None),
                    )
                    .order_by(Team.updated_at.desc())
                    .all()
                )
            out: list[TeamListItemOut] = []
            for t in teams:
                count = (
                    db.query(func.count(TeamMember.id))
                    .filter(TeamMember.team_id == t.id, TeamMember.removed_at.is_(None))
                    .scalar()
                    or 0
                )
                out.append(
                    TeamListItemOut(
                        id=t.id,
                        name=t.name,
                        description=t.description,
                        member_count=int(count),
                        archived_at=t.archived_at,
                        created_at=t.created_at,
                        updated_at=t.updated_at,
                    )
                )
            return out

    def get_team(self, org_id: UUID, user_id: UUID, role: str, team_id: UUID) -> Any:
        with get_db_session() as db:
            team = self._get_team(db, org_id, team_id, staff=is_admin_role(role))
            if is_admin_role(role):
                if team.organization_id != org_id:
                    raise TeamNotFound("Team not found")
                return self._admin_detail(db, team)

            membership = (
                db.query(TeamMember)
                .filter(TeamMember.team_id == team_id, TeamMember.user_id == user_id)
                .order_by(TeamMember.joined_team_at.desc())
                .first()
            )
            active = bool(membership and membership.removed_at is None and team.archived_at is None)
            if not membership:
                # Hide existence from non-members
                raise TeamNotFound("Team not found")
            if not active:
                return RepTeamDetailOut(
                    id=team.id,
                    name=team.name,
                    description=None,
                    archived_at=team.archived_at,
                    membership_active=False,
                    friendly_message="You're no longer a member of this team",
                    members=[],
                    assignments=[],
                )
            return self._rep_detail(db, team, user_id)

    def patch_team(
        self, org_id: UUID, user_id: UUID, role: str, team_id: UUID, payload: TeamPatchIn
    ) -> AdminTeamDetailOut:
        require_staff(role)
        with get_db_session() as db:
            team = self._get_team(db, org_id, team_id, staff=True)
            if team.version != payload.version:
                raise TeamConflict("Team was updated by someone else; refresh and try again")
            prev_name = team.name
            prev_description = team.description
            if payload.name is not None:
                team.name = payload.name
                team.name_normalized = _normalize_name(payload.name)
            if payload.description is not None:
                team.description = payload.description.strip() or None
            name_changed = team.name != prev_name
            description_changed = team.description != prev_description
            team.version += 1
            team.updated_at = _now()
            try:
                db.flush()
            except IntegrityError as exc:
                raise TeamConflict("A team with this name already exists") from exc
            event = self._event(
                db, team.id, user_id, "team_updated", payload.model_dump(exclude_none=True)
            )
            if name_changed or description_changed:
                notif.notify_team_updated(
                    db,
                    recipient_ids=self._active_member_user_ids(db, team.id),
                    team_id=team.id,
                    team_name=team.name,
                    version=team.version,
                    event_id=event.id,
                    name_changed=name_changed,
                    description_changed=description_changed,
                    exclude_ids={user_id},
                )
            return self._admin_detail(db, team)

    def add_members(
        self, org_id: UUID, user_id: UUID, role: str, team_id: UUID, payload: MembersAddIn
    ) -> AdminTeamDetailOut:
        require_staff(role)
        with get_db_session() as db:
            team = self._get_team(db, org_id, team_id, staff=True)
            if team.archived_at:
                raise TeamValidationError("Cannot modify an archived team")
            ids = self._resolve_member_ids_from_add(db, org_id, payload)
            open_assignments = (
                db.query(TeamAssignment)
                .filter(TeamAssignment.team_id == team.id, TeamAssignment.deleted_at.is_(None))
                .all()
            )
            # Inherit incomplete assignments via notification only; progress is derived.
            added: list[TeamMember] = []
            for mid in ids:
                existing = (
                    db.query(TeamMember)
                    .filter(
                        TeamMember.team_id == team.id,
                        TeamMember.user_id == mid,
                        TeamMember.removed_at.is_(None),
                    )
                    .one_or_none()
                )
                if existing:
                    continue
                # Re-add: new membership row
                m = TeamMember(
                    team_id=team.id,
                    user_id=mid,
                    added_by=user_id,
                    added_source=payload.added_source,
                    joined_team_at=_now(),
                )
                db.add(m)
                db.flush()
                added.append(m)
                notif.notify_team_added(
                    db,
                    user_id=mid,
                    team_id=team.id,
                    team_name=team.name,
                    membership_id=m.id,
                    assignment_count=len(open_assignments),
                )
            team.updated_at = _now()
            team.version += 1
            event = self._event(db, team.id, user_id, "members_added", {"count": len(ids)})
            if added:
                labels = self._person_labels(db, [m.user_id for m in added])
                recipients = self._active_member_user_ids(db, team.id)
                for m in added:
                    notif.notify_team_member_joined(
                        db,
                        recipient_ids=recipients,
                        team_id=team.id,
                        team_name=team.name,
                        member_name=labels.get(m.user_id, notif.person_label(None)),
                        membership_id=m.id,
                        event_id=event.id,
                        exclude_ids={m.user_id, user_id},
                    )
            return self._admin_detail(db, team)

    def remove_member(
        self, org_id: UUID, actor_id: UUID, role: str, team_id: UUID, member_user_id: UUID
    ) -> AdminTeamDetailOut:
        require_staff(role)
        with get_db_session() as db:
            team = self._get_team(db, org_id, team_id, staff=True)
            row = (
                db.query(TeamMember)
                .filter(
                    TeamMember.team_id == team.id,
                    TeamMember.user_id == member_user_id,
                    TeamMember.removed_at.is_(None),
                )
                .one_or_none()
            )
            if not row:
                raise TeamNotFound("Member not found")
            member_name = self._person_labels(db, [member_user_id]).get(
                member_user_id, notif.person_label(None)
            )
            row.removed_at = _now()
            row.removed_by = actor_id
            row.removal_reason = "removed_by_admin"
            notif.notify_team_removed(
                db,
                user_id=member_user_id,
                team_id=team.id,
                team_name=team.name,
                membership_id=row.id,
            )
            team.updated_at = _now()
            team.version += 1
            event = self._event(
                db, team.id, actor_id, "member_removed", {"user_id": str(member_user_id)}
            )
            notif.notify_team_member_left(
                db,
                recipient_ids=self._active_member_user_ids(db, team.id),
                team_id=team.id,
                team_name=team.name,
                member_name=member_name,
                membership_id=row.id,
                event_id=event.id,
                exclude_ids={actor_id, member_user_id},
            )
            return self._admin_detail(db, team)

    def archive_team(
        self, org_id: UUID, user_id: UUID, role: str, team_id: UUID
    ) -> AdminTeamDetailOut:
        require_staff(role)
        with get_db_session() as db:
            team = self._get_team(db, org_id, team_id, staff=True)
            if team.archived_at:
                return self._admin_detail(db, team)
            team.archived_at = _now()
            team.updated_at = _now()
            team.version += 1
            members = (
                db.query(TeamMember)
                .filter(TeamMember.team_id == team.id, TeamMember.removed_at.is_(None))
                .all()
            )
            for m in members:
                notif.notify_team_archived(
                    db, user_id=m.user_id, team_id=team.id, team_name=team.name
                )
            self._event(db, team.id, user_id, "team_archived", {})
            return self._admin_detail(db, team)

    def create_assignment(
        self,
        org_id: UUID,
        user_id: UUID,
        role: str,
        team_id: UUID,
        payload: AssignmentCreateIn,
    ) -> TeamAssignmentOut:
        require_staff(role)
        with get_db_session() as db:
            team = self._get_team(db, org_id, team_id, staff=True)
            if team.archived_at:
                raise TeamValidationError("Cannot assign on an archived team")
            if payload.assignment_type not in ASSIGNMENT_TYPES:
                raise TeamValidationError("Invalid assignment type")
            if payload.assignment_type != "custom_task" and payload.ref_id is None:
                raise TeamValidationError("ref_id required for this assignment type")
            row = TeamAssignment(
                team_id=team.id,
                assignment_type=payload.assignment_type,
                ref_id=payload.ref_id,
                title=payload.title.strip(),
                note=payload.note,
                due_at=payload.due_at,
                assigned_by=user_id,
                created_at=_now(),
            )
            db.add(row)
            db.flush()
            members = (
                db.query(TeamMember)
                .filter(TeamMember.team_id == team.id, TeamMember.removed_at.is_(None))
                .all()
            )
            for m in members:
                notif.notify_assignment_created(
                    db,
                    user_id=m.user_id,
                    team_id=team.id,
                    assignment_id=row.id,
                    title=row.title,
                )
            team.updated_at = _now()
            team.version += 1
            self._event(db, team.id, user_id, "assignment_created", {"assignment_id": str(row.id)})
            return self._assignment_out(db, row, team.id, viewer_id=None, admin=True)

    def patch_assignment(
        self,
        org_id: UUID,
        user_id: UUID,
        role: str,
        team_id: UUID,
        assignment_id: UUID,
        payload: AssignmentPatchIn,
    ) -> TeamAssignmentOut:
        require_staff(role)
        with get_db_session() as db:
            team = self._get_team(db, org_id, team_id, staff=True)
            row = self._get_assignment(db, team.id, assignment_id)
            if payload.title is not None:
                row.title = payload.title.strip()
            if payload.note is not None:
                row.note = payload.note
            if payload.due_at is not None:
                row.due_at = payload.due_at
            team.updated_at = _now()
            team.version += 1
            self._event(db, team.id, user_id, "assignment_updated", {"assignment_id": str(row.id)})
            return self._assignment_out(db, row, team.id, viewer_id=None, admin=True)

    def delete_assignment(
        self, org_id: UUID, user_id: UUID, role: str, team_id: UUID, assignment_id: UUID
    ) -> None:
        require_staff(role)
        with get_db_session() as db:
            team = self._get_team(db, org_id, team_id, staff=True)
            row = self._get_assignment(db, team.id, assignment_id)
            row.deleted_at = _now()
            team.updated_at = _now()
            team.version += 1
            self._event(db, team.id, user_id, "assignment_deleted", {"assignment_id": str(row.id)})

    def complete_custom_task(
        self, org_id: UUID, user_id: UUID, role: str, team_id: UUID, assignment_id: UUID
    ) -> TeamAssignmentOut:
        with get_db_session() as db:
            team = db.query(Team).filter(Team.id == team_id).one_or_none()
            if not team:
                raise TeamNotFound("Team not found")
            if is_admin_role(role):
                if team.organization_id != org_id:
                    raise TeamNotFound("Team not found")
            else:
                membership = (
                    db.query(TeamMember)
                    .filter(
                        TeamMember.team_id == team_id,
                        TeamMember.user_id == user_id,
                        TeamMember.removed_at.is_(None),
                    )
                    .one_or_none()
                )
                if not membership or team.archived_at:
                    raise TeamNotFound("Team not found")
            row = self._get_assignment(db, team.id, assignment_id)
            if row.assignment_type != "custom_task":
                raise TeamValidationError("Only custom tasks can be marked complete here")
            existing = (
                db.query(TeamAssignmentCompletion)
                .filter(
                    TeamAssignmentCompletion.assignment_id == row.id,
                    TeamAssignmentCompletion.user_id == user_id,
                )
                .one_or_none()
            )
            if not existing:
                db.add(
                    TeamAssignmentCompletion(
                        assignment_id=row.id,
                        user_id=user_id,
                        completed_at=_now(),
                        marked_by=user_id,
                    )
                )
            return self._assignment_out(
                db, row, team.id, viewer_id=user_id, admin=is_admin_role(role)
            )

    def performance(
        self, org_id: UUID, user_id: UUID, role: str, team_id: UUID
    ) -> TeamPerformanceOut:
        """High-level team agenda: staff of the org, or an active member of the team."""
        with get_db_session() as db:
            staff = is_admin_role(role)
            team = self._get_team(db, org_id, team_id, staff=staff)
            if not staff:
                membership = (
                    db.query(TeamMember)
                    .filter(
                        TeamMember.team_id == team.id,
                        TeamMember.user_id == user_id,
                        TeamMember.removed_at.is_(None),
                    )
                    .first()
                )
                if not membership or team.archived_at is not None:
                    raise TeamNotFound("Team not found")
            members = (
                db.query(TeamMember, Profile)
                .join(Profile, Profile.id == TeamMember.user_id)
                .filter(TeamMember.team_id == team.id, TeamMember.removed_at.is_(None))
                .all()
            )
            member_ids = [m.user_id for m, _ in members]
            metrics = {
                str(r["user_id"]): r
                for r in picker_mod.load_metric_rows_for_users(db, org_id, member_ids)
            }
            assignments = (
                db.query(TeamAssignment)
                .filter(TeamAssignment.team_id == team.id, TeamAssignment.deleted_at.is_(None))
                .all()
            )

            perf_members: list[PerformanceMemberRow] = []
            scores: list[float] = []
            for m, profile in members:
                met = metrics.get(str(m.user_id)) or {}
                overall = met.get("overall_pct")
                if overall is not None:
                    scores.append(float(overall))
                assign_pct = self._member_assignment_pct(db, m.user_id, assignments)
                perf_members.append(
                    PerformanceMemberRow(
                        user_id=m.user_id,
                        full_name=profile.full_name,
                        overall_pct=float(overall) if overall is not None else None,
                        practice_hours=(
                            float(met["practice_hours"])
                            if met.get("practice_hours") is not None
                            else None
                        ),
                        last_practice_at=met.get("last_practice_at"),
                        modules_completed=int(met.get("modules_completed") or 0),
                        assignment_completion_pct=assign_pct,
                    )
                )

            skills_rows, skills_available, weak = self._skill_breakdown(db, member_ids)
            overdue = 0
            assign_outs: list[TeamAssignmentOut] = []
            completion_vals: list[float] = []
            for a in assignments:
                out = self._assignment_out(db, a, team.id, viewer_id=None, admin=True)
                assign_outs.append(out)
                if out.overdue_count:
                    overdue += out.overdue_count
                if out.completion_pct is not None:
                    completion_vals.append(out.completion_pct)

            return TeamPerformanceOut(
                member_count=len(members),
                team_avg_score=(sum(scores) / len(scores)) if scores else None,
                assignment_completion_pct=(
                    sum(completion_vals) / len(completion_vals) if completion_vals else None
                ),
                overdue_count=overdue,
                members=perf_members,
                skills=skills_rows,
                skills_available=skills_available,
                weak_skills=weak,
                assignments=assign_outs,
            )

    # --- internals ---

    def _resolve_member_ids(self, db: Session, org_id: UUID, payload: TeamCreateIn) -> list[UUID]:
        ids: list[UUID] = list(payload.member_ids or [])
        if payload.resolve_filter is not None:
            resolved = picker_mod.resolve_filter(db, org_id, payload.resolve_filter)
            ids.extend(resolved.user_ids)
        return self._validate_rep_ids(db, org_id, ids)

    def _resolve_member_ids_from_add(
        self, db: Session, org_id: UUID, payload: MembersAddIn
    ) -> list[UUID]:
        ids: list[UUID] = list(payload.user_ids or [])
        if payload.resolve_filter is not None:
            resolved = picker_mod.resolve_filter(db, org_id, payload.resolve_filter)
            ids.extend(resolved.user_ids)
        return self._validate_rep_ids(db, org_id, ids)

    def _validate_rep_ids(self, db: Session, org_id: UUID, ids: list[UUID]) -> list[UUID]:
        unique: list[UUID] = []
        seen: set[UUID] = set()
        for i in ids:
            if i in seen:
                continue
            seen.add(i)
            unique.append(i)
        if not unique:
            return []
        rows = (
            db.query(Profile)
            .filter(Profile.id.in_(unique), Profile.organization_id == org_id)
            .all()
        )
        by_id = {r.id: r for r in rows}
        out: list[UUID] = []
        for uid in unique:
            p = by_id.get(uid)
            if not p:
                continue
            role = normalize_role(p.role)
            if role != "salesrep":
                continue
            out.append(uid)
        return out

    def _get_team(self, db: Session, org_id: UUID, team_id: UUID, *, staff: bool) -> Team:
        team = db.query(Team).filter(Team.id == team_id).one_or_none()
        if not team:
            raise TeamNotFound("Team not found")
        if staff and team.organization_id != org_id:
            raise TeamNotFound("Team not found")
        if not staff and team.organization_id != org_id:
            # Reps may belong across? No — org scoped. Still 404.
            raise TeamNotFound("Team not found")
        return team

    def _get_assignment(self, db: Session, team_id: UUID, assignment_id: UUID) -> TeamAssignment:
        row = (
            db.query(TeamAssignment)
            .filter(
                TeamAssignment.id == assignment_id,
                TeamAssignment.team_id == team_id,
                TeamAssignment.deleted_at.is_(None),
            )
            .one_or_none()
        )
        if not row:
            raise TeamNotFound("Assignment not found")
        return row

    def _event(
        self, db: Session, team_id: UUID, actor_id: Optional[UUID], event_type: str, payload: dict
    ) -> TeamEvent:
        row = TeamEvent(
            id=uuid4(),
            team_id=team_id,
            actor_id=actor_id,
            event_type=event_type,
            payload=payload,
            created_at=_now(),
        )
        db.add(row)
        return row

    def _active_member_user_ids(self, db: Session, team_id: UUID) -> list[UUID]:
        return [
            uid
            for (uid,) in db.query(TeamMember.user_id)
            .filter(TeamMember.team_id == team_id, TeamMember.removed_at.is_(None))
            .all()
        ]

    def _person_labels(self, db: Session, user_ids: list[UUID]) -> dict[UUID, str]:
        if not user_ids:
            return {}
        rows = db.query(Profile.id, Profile.full_name).filter(Profile.id.in_(user_ids)).all()
        found = {uid: notif.person_label(name) for uid, name in rows}
        return {uid: found.get(uid, notif.person_label(None)) for uid in user_ids}

    def _member_outs(self, db: Session, team_id: UUID) -> list[TeamMemberOut]:
        rows = (
            db.query(TeamMember, Profile)
            .join(Profile, Profile.id == TeamMember.user_id)
            .filter(TeamMember.team_id == team_id, TeamMember.removed_at.is_(None))
            .order_by(Profile.full_name.asc().nullslast())
            .all()
        )
        # hatch enrolled via picker CTE is heavy; use a simple min enrollment query
        user_ids = [m.user_id for m, _ in rows]
        enrolled: dict[UUID, datetime] = {}
        if user_ids:
            for uid, enrolled_at in (
                db.query(HatchEnrollment.user_id, func.min(HatchEnrollment.enrolled_at))
                .filter(HatchEnrollment.user_id.in_(user_ids))
                .group_by(HatchEnrollment.user_id)
                .all()
            ):
                enrolled[uid] = enrolled_at
        return [
            TeamMemberOut(
                user_id=m.user_id,
                full_name=p.full_name,
                role=normalize_role(p.role),
                account_joined_at=p.created_at,
                hatch_enrolled_at=enrolled.get(m.user_id),
                joined_team_at=m.joined_team_at,
            )
            for m, p in rows
        ]

    def _admin_detail(self, db: Session, team: Team) -> AdminTeamDetailOut:
        assignments = (
            db.query(TeamAssignment)
            .filter(TeamAssignment.team_id == team.id, TeamAssignment.deleted_at.is_(None))
            .order_by(TeamAssignment.created_at.desc())
            .all()
        )
        return AdminTeamDetailOut(
            id=team.id,
            name=team.name,
            description=team.description,
            organization_id=team.organization_id,
            version=team.version,
            filter_snapshot=team.filter_snapshot,
            archived_at=team.archived_at,
            created_at=team.created_at,
            updated_at=team.updated_at,
            members=self._member_outs(db, team.id),
            assignments=[
                self._assignment_out(db, a, team.id, viewer_id=None, admin=True)
                for a in assignments
            ],
        )

    def _rep_detail(self, db: Session, team: Team, user_id: UUID) -> RepTeamDetailOut:
        assignments = (
            db.query(TeamAssignment)
            .filter(TeamAssignment.team_id == team.id, TeamAssignment.deleted_at.is_(None))
            .order_by(TeamAssignment.due_at.asc().nullslast(), TeamAssignment.created_at.desc())
            .all()
        )
        # Deduplicate by (type, ref_id) for modules/scenarios/courses in the rep's own view.
        seen: set[tuple[str, Optional[UUID]]] = set()
        deduped: list[TeamAssignment] = []
        for a in assignments:
            key = (a.assignment_type, a.ref_id)
            if a.assignment_type != "custom_task" and a.ref_id is not None:
                if key in seen:
                    continue
                seen.add(key)
            deduped.append(a)
        return RepTeamDetailOut(
            id=team.id,
            name=team.name,
            description=team.description,
            archived_at=team.archived_at,
            membership_active=True,
            friendly_message=None,
            members=self._member_outs(db, team.id),
            assignments=[
                self._assignment_out(db, a, team.id, viewer_id=user_id, admin=False)
                for a in deduped
            ],
        )

    def _assignment_complete_for_user(
        self, db: Session, assignment: TeamAssignment, user_id: UUID
    ) -> bool:
        if assignment.assignment_type == "custom_task":
            return (
                db.query(TeamAssignmentCompletion)
                .filter(
                    TeamAssignmentCompletion.assignment_id == assignment.id,
                    TeamAssignmentCompletion.user_id == user_id,
                )
                .first()
                is not None
            )
        if assignment.assignment_type == "module" and assignment.ref_id:
            row = (
                db.query(HatchModuleProgress)
                .join(HatchEnrollment, HatchModuleProgress.enrollment_id == HatchEnrollment.id)
                .filter(
                    HatchModuleProgress.module_id == assignment.ref_id,
                    HatchModuleProgress.status == "completed",
                    HatchEnrollment.user_id == user_id,
                )
                .first()
            )
            return row is not None
        if assignment.assignment_type == "scenario" and assignment.ref_id:
            q = (
                db.query(TrainingSession.id)
                .filter(
                    TrainingSession.user_id == user_id,
                    TrainingSession.status == "completed",
                    or_(
                        TrainingSession.session_metadata["scenario_id"].astext
                        == str(assignment.ref_id),
                        TrainingSession.open_house_scenario_id == assignment.ref_id,
                    ),
                )
                .first()
            )
            return q is not None
        if assignment.assignment_type == "course" and assignment.ref_id:
            enr = (
                db.query(HatchEnrollment)
                .filter(
                    HatchEnrollment.user_id == user_id,
                    HatchEnrollment.course_id == assignment.ref_id,
                    HatchEnrollment.status.in_(["completed", "graduated"]),
                )
                .first()
            )
            return enr is not None
        return False

    def _assignment_out(
        self,
        db: Session,
        row: TeamAssignment,
        team_id: UUID,
        *,
        viewer_id: Optional[UUID],
        admin: bool,
    ) -> TeamAssignmentOut:
        my_completed = None
        completion_pct = None
        overdue_count = None
        if viewer_id is not None:
            my_completed = self._assignment_complete_for_user(db, row, viewer_id)
        if admin:
            members = (
                db.query(TeamMember.user_id)
                .filter(TeamMember.team_id == team_id, TeamMember.removed_at.is_(None))
                .all()
            )
            if members:
                done = 0
                overdue = 0
                now = _now()
                for (uid,) in members:
                    complete = self._assignment_complete_for_user(db, row, uid)
                    if complete:
                        done += 1
                    elif row.due_at and row.due_at < now:
                        overdue += 1
                completion_pct = round(100.0 * done / len(members), 1)
                overdue_count = overdue
        return TeamAssignmentOut(
            id=row.id,
            assignment_type=row.assignment_type,  # type: ignore[arg-type]
            ref_id=row.ref_id,
            title=row.title,
            note=row.note,
            due_at=row.due_at,
            assigned_by=row.assigned_by,
            created_at=row.created_at,
            my_completed=my_completed,
            completion_pct=completion_pct,
            overdue_count=overdue_count,
        )

    def _member_assignment_pct(
        self, db: Session, user_id: UUID, assignments: list[TeamAssignment]
    ) -> Optional[float]:
        if not assignments:
            return None
        done = sum(1 for a in assignments if self._assignment_complete_for_user(db, a, user_id))
        return round(100.0 * done / len(assignments), 1)

    def _skill_breakdown(
        self, db: Session, member_ids: list[UUID]
    ) -> tuple[list[SkillBreakdownRow], bool, list[str]]:
        skills = db.query(Skill).filter(Skill.is_active.in_(["true", "True", "1", "t"])).all()
        # Also accept any skills if is_active quirky
        if not skills:
            skills = db.query(Skill).all()
        if not skills or not member_ids:
            return [], False, []

        rows: list[SkillBreakdownRow] = []
        weak: list[str] = []
        any_score = False
        for skill in skills:
            latest = (
                db.query(
                    func.avg(SkillScore.score_normalized),
                    func.sum(SkillScore.sample_size),
                )
                .filter(
                    SkillScore.skill_id == skill.id,
                    SkillScore.rep_id.in_(member_ids),
                    SkillScore.period_type == "weekly",
                )
                .one()
            )
            avg, samples = latest
            sample_size = int(samples or 0)
            avg_f = float(avg) if avg is not None and sample_size > 0 else None
            if avg_f is not None:
                any_score = True
                if avg_f < 60:
                    weak.append(skill.name)
            rows.append(
                SkillBreakdownRow(
                    skill_id=skill.id,
                    skill_name=skill.name,
                    avg_score=round(avg_f, 1) if avg_f is not None else None,
                    sample_size=sample_size,
                )
            )
        return rows, any_score, weak
