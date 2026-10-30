"""Work Board business logic.

Three kinds of items exist:
  - "manual": created directly by an admin or rep, status driven entirely by the user.
  - "course_unassigned" / "scenario_unassigned": auto-created when an admin publishes a
    course / saves a training scenario and nobody ends up assigned to it.
  - "course_assignment" / "scenario_assignment": auto-created per rep when an admin
    assigns a course or training scenario. Their status is derived live from the
    underlying enrollment / scenario-assignment completion state rather than stored,
    so we don't need to hook every completion code path.
"""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Iterable, Optional
from uuid import UUID

from sqlalchemy import and_, exists, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db_session
from app.features.auth.role_model import is_admin_role
from app.models.hatch_enrollments import HatchEnrollment
from app.models.profiles import Profile
from app.models.work_board import WorkBoardItem, WorkBoardItemAssignee

from .notifications import push_work_board_notification
from .schemas import (
    WorkBoardAssignee,
    WorkBoardItemCreate,
    WorkBoardItemOut,
    WorkBoardItemUpdate,
    WorkBoardSummaryOut,
)

logger = logging.getLogger(__name__)

_DONE_ENROLLMENT_STATUSES = {"completed", "graduated"}


class WorkBoardService:
    # ------------------------------------------------------------------
    # Serialization / visibility
    # ------------------------------------------------------------------

    def _effective_status(self, db: Session, item: WorkBoardItem) -> str:
        """Derive live status for assignment-tracking items; stored status otherwise."""
        if item.status == "done":
            return "done"
        if item.kind == "course_assignment" and item.source_enrollment_id:
            enrollment = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.id == item.source_enrollment_id)
                .first()
            )
            if enrollment and enrollment.status in _DONE_ENROLLMENT_STATUSES:
                return "done"
            if enrollment and enrollment.status == "in_progress":
                return "in_progress"
        return item.status

    def _to_out(
        self,
        db: Session,
        item: WorkBoardItem,
        profiles_by_id: dict[UUID, Profile],
        assignee_ids_by_item: dict[UUID, list[UUID]],
    ) -> WorkBoardItemOut:
        ordered_ids: list[UUID] = []
        if item.assignee_id:
            ordered_ids.append(item.assignee_id)
        for pid in assignee_ids_by_item.get(item.id, []):
            if pid not in ordered_ids:
                ordered_ids.append(pid)
        assignees = [
            WorkBoardAssignee(id=p.id, full_name=p.full_name, email=p.email)
            for p in (profiles_by_id.get(pid) for pid in ordered_ids)
            if p is not None
        ]
        creator = profiles_by_id.get(item.created_by)
        return WorkBoardItemOut(
            id=item.id,
            kind=item.kind,
            title=item.title,
            description=item.description,
            status=self._effective_status(db, item),
            priority=item.priority,
            assignees=assignees,
            created_by=WorkBoardAssignee(
                id=creator.id if creator else item.created_by,
                full_name=creator.full_name if creator else None,
                email=creator.email if creator else None,
            ),
            action_url=item.action_url,
            action_label=item.action_label,
            due_date=item.due_date,
            auto_generated=item.auto_generated,
            completed_at=item.completed_at,
            created_at=item.created_at,
            updated_at=item.updated_at,
        )

    def _owns_or_assigned_clause(self, user_id: UUID):
        return or_(
            WorkBoardItem.assignee_id == user_id,
            WorkBoardItem.created_by == user_id,
            exists().where(
                and_(
                    WorkBoardItemAssignee.work_board_item_id == WorkBoardItem.id,
                    WorkBoardItemAssignee.profile_id == user_id,
                )
            ),
        )

    def _visibility_filter(self, query, organization_id: UUID, user_id: UUID, role: str):
        query = query.filter(WorkBoardItem.organization_id == organization_id)
        if is_admin_role(role):
            return query
        return query.filter(self._owns_or_assigned_clause(user_id))

    def _hydrate_assignee_ids(
        self, db: Session, items: Iterable[WorkBoardItem]
    ) -> dict[UUID, list[UUID]]:
        item_ids = [i.id for i in items]
        if not item_ids:
            return {}
        rows = (
            db.query(WorkBoardItemAssignee.work_board_item_id, WorkBoardItemAssignee.profile_id)
            .filter(WorkBoardItemAssignee.work_board_item_id.in_(item_ids))
            .all()
        )
        out: dict[UUID, list[UUID]] = {}
        for item_id, profile_id in rows:
            out.setdefault(item_id, []).append(profile_id)
        return out

    def _hydrate_profiles(
        self,
        db: Session,
        items: Iterable[WorkBoardItem],
        assignee_ids_by_item: dict[UUID, list[UUID]],
    ) -> dict[UUID, Profile]:
        ids = {i.assignee_id for i in items if i.assignee_id} | {i.created_by for i in items}
        for extra in assignee_ids_by_item.values():
            ids |= set(extra)
        if not ids:
            return {}
        rows = db.query(Profile).filter(Profile.id.in_(ids)).all()
        return {p.id: p for p in rows}

    # ------------------------------------------------------------------
    # Reads
    # ------------------------------------------------------------------

    def list_items(
        self,
        organization_id: UUID,
        user_id: UUID,
        role: str,
        status: Optional[str] = None,
        mine: bool = False,
    ) -> list[WorkBoardItemOut]:
        with get_db_session() as db:
            query = db.query(WorkBoardItem)
            query = self._visibility_filter(query, organization_id, user_id, role)
            if mine:
                query = query.filter(self._owns_or_assigned_clause(user_id))
            if status:
                query = query.filter(WorkBoardItem.status == status)
            items = query.order_by(WorkBoardItem.created_at.desc()).all()
            assignee_ids_by_item = self._hydrate_assignee_ids(db, items)
            profiles_by_id = self._hydrate_profiles(db, items, assignee_ids_by_item)
            return [self._to_out(db, item, profiles_by_id, assignee_ids_by_item) for item in items]

    def get_summary(self, organization_id: UUID, user_id: UUID, role: str) -> WorkBoardSummaryOut:
        with get_db_session() as db:
            query = db.query(WorkBoardItem)
            query = self._visibility_filter(query, organization_id, user_id, role)
            items = query.all()
            assignee_ids_by_item = self._hydrate_assignee_ids(db, items)
            today = date.today()
            week_start = datetime.now(timezone.utc) - timedelta(
                days=datetime.now(timezone.utc).weekday()
            )
            open_count = 0
            in_progress = 0
            overdue = 0
            no_owner = 0
            done_this_week = 0
            for item in items:
                effective = self._effective_status(db, item)
                if effective != "done":
                    open_count += 1
                    if effective == "in_progress":
                        in_progress += 1
                    if item.due_date and item.due_date < today:
                        overdue += 1
                    if item.assignee_id is None and not assignee_ids_by_item.get(item.id):
                        no_owner += 1
                elif item.completed_at and item.completed_at >= week_start:
                    done_this_week += 1
            return WorkBoardSummaryOut(
                open=open_count,
                in_progress=in_progress,
                overdue=overdue,
                no_owner=no_owner,
                done_this_week=done_this_week,
            )

    # ------------------------------------------------------------------
    # Manual CRUD
    # ------------------------------------------------------------------

    def create_manual_item(
        self, organization_id: UUID, user_id: UUID, role: str, payload: WorkBoardItemCreate
    ) -> WorkBoardItemOut:
        assignee_id = payload.assignee_id
        if assignee_id and assignee_id != user_id and not is_admin_role(role):
            raise PermissionError("Only an admin can assign work to someone else")
        with get_db_session() as db:
            if assignee_id:
                assignee = (
                    db.query(Profile)
                    .filter(Profile.id == assignee_id, Profile.organization_id == organization_id)
                    .first()
                )
                if not assignee:
                    raise ValueError("Assignee not found in this organization")
            item = WorkBoardItem(
                organization_id=organization_id,
                kind="manual",
                title=payload.title.strip(),
                description=(payload.description or "").strip() or None,
                assignee_id=assignee_id,
                created_by=user_id,
                due_date=payload.due_date,
                priority=payload.priority,
                auto_generated=False,
            )
            db.add(item)
            db.flush()
            if assignee_id and assignee_id != user_id:
                assignee_profile = db.query(Profile).filter(Profile.id == assignee_id).first()
                if assignee_profile:
                    push_work_board_notification(
                        assignee_profile,
                        notif_type="work_board.task_assigned",
                        title="New task assigned to you",
                        body=item.title,
                        action_url="/work-board",
                        action_label="Open Work Board",
                    )
            assignee_ids_by_item = self._hydrate_assignee_ids(db, [item])
            profiles_by_id = self._hydrate_profiles(db, [item], assignee_ids_by_item)
            return self._to_out(db, item, profiles_by_id, assignee_ids_by_item)

    def update_item(
        self,
        organization_id: UUID,
        user_id: UUID,
        role: str,
        item_id: UUID,
        payload: WorkBoardItemUpdate,
    ) -> WorkBoardItemOut:
        with get_db_session() as db:
            item = (
                db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.id == item_id, WorkBoardItem.organization_id == organization_id
                )
                .first()
            )
            if not item:
                raise ValueError("Work item not found")

            is_owner_of_item = item.created_by == user_id or item.assignee_id == user_id
            if not is_admin_role(role) and not is_owner_of_item:
                raise PermissionError("Not authorized to edit this item")

            if payload.assignee_id is not None and payload.assignee_id != item.assignee_id:
                if not is_admin_role(role) and payload.assignee_id != user_id:
                    raise PermissionError("Only an admin can reassign this item")
                assignee = (
                    db.query(Profile)
                    .filter(
                        Profile.id == payload.assignee_id,
                        Profile.organization_id == organization_id,
                    )
                    .first()
                )
                if not assignee:
                    raise ValueError("Assignee not found in this organization")
                item.assignee_id = payload.assignee_id
                push_work_board_notification(
                    assignee,
                    notif_type="work_board.task_assigned",
                    title="A task was assigned to you",
                    body=item.title,
                    action_url="/work-board",
                    action_label="Open Work Board",
                )

            if payload.title is not None:
                item.title = payload.title.strip()
            if payload.description is not None:
                item.description = payload.description.strip() or None
            if payload.due_date is not None:
                item.due_date = payload.due_date
            if payload.priority is not None:
                item.priority = payload.priority
            if payload.status is not None and payload.status != item.status:
                item.status = payload.status
                item.completed_at = datetime.now(timezone.utc) if payload.status == "done" else None
                notify_target_id = item.created_by if item.created_by != user_id else None
                if notify_target_id:
                    creator = db.query(Profile).filter(Profile.id == notify_target_id).first()
                    if creator:
                        push_work_board_notification(
                            creator,
                            notif_type="work_board.task_status_changed",
                            title=f"Task marked {payload.status.replace('_', ' ')}",
                            body=item.title,
                            action_url="/work-board",
                            action_label="Open Work Board",
                        )

            db.flush()
            assignee_ids_by_item = self._hydrate_assignee_ids(db, [item])
            profiles_by_id = self._hydrate_profiles(db, [item], assignee_ids_by_item)
            return self._to_out(db, item, profiles_by_id, assignee_ids_by_item)

    def delete_item(self, organization_id: UUID, user_id: UUID, role: str, item_id: UUID) -> None:
        with get_db_session() as db:
            item = (
                db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.id == item_id, WorkBoardItem.organization_id == organization_id
                )
                .first()
            )
            if not item:
                raise ValueError("Work item not found")
            if item.created_by != user_id and not is_admin_role(role):
                raise PermissionError("Not authorized to delete this item")
            db.delete(item)

    def add_assignee(
        self, organization_id: UUID, user_id: UUID, role: str, item_id: UUID, profile_id: UUID
    ) -> WorkBoardItemOut:
        with get_db_session() as db:
            item = (
                db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.id == item_id, WorkBoardItem.organization_id == organization_id
                )
                .first()
            )
            if not item:
                raise ValueError("Work item not found")
            if not is_admin_role(role) and item.created_by != user_id:
                raise PermissionError("Only an admin or the ticket creator can assign people to it")

            assignee = (
                db.query(Profile)
                .filter(Profile.id == profile_id, Profile.organization_id == organization_id)
                .first()
            )
            if not assignee:
                raise ValueError("Assignee not found in this organization")

            already_assigned = item.assignee_id == profile_id or (
                db.query(WorkBoardItemAssignee)
                .filter(
                    WorkBoardItemAssignee.work_board_item_id == item_id,
                    WorkBoardItemAssignee.profile_id == profile_id,
                )
                .first()
                is not None
            )
            if not already_assigned:
                if item.assignee_id is None:
                    item.assignee_id = profile_id
                else:
                    db.add(WorkBoardItemAssignee(work_board_item_id=item_id, profile_id=profile_id))
                db.flush()
                push_work_board_notification(
                    assignee,
                    notif_type="work_board.task_assigned",
                    title="You were added to a task",
                    body=item.title,
                    action_url="/work-board",
                    action_label="Open Work Board",
                )

            assignee_ids_by_item = self._hydrate_assignee_ids(db, [item])
            profiles_by_id = self._hydrate_profiles(db, [item], assignee_ids_by_item)
            return self._to_out(db, item, profiles_by_id, assignee_ids_by_item)

    def remove_assignee(
        self, organization_id: UUID, user_id: UUID, role: str, item_id: UUID, profile_id: UUID
    ) -> WorkBoardItemOut:
        with get_db_session() as db:
            item = (
                db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.id == item_id, WorkBoardItem.organization_id == organization_id
                )
                .first()
            )
            if not item:
                raise ValueError("Work item not found")
            if not is_admin_role(role) and item.created_by != user_id:
                raise PermissionError(
                    "Only an admin or the ticket creator can remove people from it"
                )

            if item.assignee_id == profile_id:
                # Promote another assignee into the primary slot so the ticket keeps an owner.
                replacement = (
                    db.query(WorkBoardItemAssignee)
                    .filter(WorkBoardItemAssignee.work_board_item_id == item_id)
                    .first()
                )
                item.assignee_id = replacement.profile_id if replacement else None
                if replacement:
                    db.delete(replacement)
            else:
                db.query(WorkBoardItemAssignee).filter(
                    WorkBoardItemAssignee.work_board_item_id == item_id,
                    WorkBoardItemAssignee.profile_id == profile_id,
                ).delete()
            db.flush()

            assignee_ids_by_item = self._hydrate_assignee_ids(db, [item])
            profiles_by_id = self._hydrate_profiles(db, [item], assignee_ids_by_item)
            return self._to_out(db, item, profiles_by_id, assignee_ids_by_item)

    # ------------------------------------------------------------------
    # Auto-generated items (hooked from course publish / enroll / scenario assign)
    # ------------------------------------------------------------------

    def ensure_course_unassigned_item(
        self,
        organization_id: UUID,
        course_id: UUID,
        course_title: str,
        enrolled_count: int,
        admin_id: Optional[UUID],
    ) -> None:
        with get_db_session() as db:
            existing = (
                db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.organization_id == organization_id,
                    WorkBoardItem.kind == "course_unassigned",
                    WorkBoardItem.source_course_id == course_id,
                    WorkBoardItem.status != "done",
                )
                .first()
            )
            if enrolled_count > 0:
                if existing:
                    existing.status = "done"
                    existing.completed_at = datetime.now(timezone.utc)
                return
            if existing or not admin_id:
                return
            item = WorkBoardItem(
                organization_id=organization_id,
                kind="course_unassigned",
                title=f'Course "{course_title}" has nobody enrolled',
                description="This course was published but no reps are enrolled in it yet.",
                assignee_id=admin_id,
                created_by=admin_id,
                source_course_id=course_id,
                action_url=f"/library/{course_id}",
                action_label="Open course",
                auto_generated=True,
            )
            db.add(item)
            db.flush()
            admin = db.query(Profile).filter(Profile.id == admin_id).first()
            if admin:
                push_work_board_notification(
                    admin,
                    notif_type="work_board.task_unassigned_alert",
                    title="Nobody is enrolled in a published course",
                    body=course_title,
                    action_url="/work-board",
                    action_label="Open Work Board",
                )

    def create_course_assignment_items(
        self,
        organization_id: UUID,
        course_id: UUID,
        course_title: str,
        assignments: list[tuple[UUID, UUID]],
        assigned_by_id: UUID,
    ) -> None:
        """``assignments`` is a list of (profile_id, enrollment_id) pairs."""
        if not assignments:
            return
        with get_db_session() as db:
            for profile_id, enrollment_id in assignments:
                item = WorkBoardItem(
                    organization_id=organization_id,
                    kind="course_assignment",
                    title=f'Complete course: "{course_title}"',
                    assignee_id=profile_id,
                    created_by=assigned_by_id,
                    source_course_id=course_id,
                    source_enrollment_id=enrollment_id,
                    action_url="/home/programs",
                    action_label="Open course",
                    auto_generated=True,
                )
                db.add(item)
                try:
                    db.flush()
                except IntegrityError:
                    db.rollback()
                    continue

            existing = (
                db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.organization_id == organization_id,
                    WorkBoardItem.kind == "course_unassigned",
                    WorkBoardItem.source_course_id == course_id,
                    WorkBoardItem.status != "done",
                )
                .first()
            )
            if existing:
                existing.status = "done"
                existing.completed_at = datetime.now(timezone.utc)

    def sync_scenario_assignment_items(
        self,
        organization_id: UUID,
        scenario_id: UUID,
        scenario_title: str,
        assignments: list[tuple[UUID, UUID]],
        assigned_by_id: UUID,
    ) -> None:
        """``assignments`` is the *current* full set of (profile_id, assignment_id) pairs."""
        with get_db_session() as db:
            current_assignment_ids = {assignment_id for _, assignment_id in assignments}
            stale = (
                db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.organization_id == organization_id,
                    WorkBoardItem.kind == "scenario_assignment",
                    WorkBoardItem.source_scenario_id == scenario_id,
                )
                .all()
            )
            for item in stale:
                if item.source_assignment_id not in current_assignment_ids:
                    db.delete(item)
            db.flush()

            existing_assignment_ids = {
                item.source_assignment_id
                for item in db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.organization_id == organization_id,
                    WorkBoardItem.kind == "scenario_assignment",
                    WorkBoardItem.source_scenario_id == scenario_id,
                )
                .all()
            }

            for profile_id, assignment_id in assignments:
                if assignment_id in existing_assignment_ids:
                    continue
                item = WorkBoardItem(
                    organization_id=organization_id,
                    kind="scenario_assignment",
                    title=f'Complete training scenario: "{scenario_title}"',
                    assignee_id=profile_id,
                    created_by=assigned_by_id,
                    source_scenario_id=scenario_id,
                    source_assignment_id=assignment_id,
                    action_url="/training/playground",
                    action_label="Open scenario",
                    auto_generated=True,
                )
                db.add(item)
                try:
                    db.flush()
                except IntegrityError:
                    db.rollback()
                    continue
                profile = db.query(Profile).filter(Profile.id == profile_id).first()
                if profile:
                    push_work_board_notification(
                        profile,
                        notif_type="work_board.task_assigned",
                        title="New training scenario assigned to you",
                        body=scenario_title,
                        action_url="/training/playground",
                        action_label="Open scenario",
                    )

            unassigned_existing = (
                db.query(WorkBoardItem)
                .filter(
                    WorkBoardItem.organization_id == organization_id,
                    WorkBoardItem.kind == "scenario_unassigned",
                    WorkBoardItem.source_scenario_id == scenario_id,
                    WorkBoardItem.status != "done",
                )
                .first()
            )
            if assignments:
                if unassigned_existing:
                    unassigned_existing.status = "done"
                    unassigned_existing.completed_at = datetime.now(timezone.utc)
            elif not unassigned_existing:
                db.add(
                    WorkBoardItem(
                        organization_id=organization_id,
                        kind="scenario_unassigned",
                        title=f'Training scenario "{scenario_title}" has nobody assigned',
                        description="This scenario was created but no reps are assigned to practice it yet.",
                        assignee_id=assigned_by_id,
                        created_by=assigned_by_id,
                        source_scenario_id=scenario_id,
                        action_url="/training/scenarios",
                        action_label="Assign reps",
                        auto_generated=True,
                    )
                )
