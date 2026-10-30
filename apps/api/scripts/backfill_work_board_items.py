#!/usr/bin/env python3
"""
One-time backfill: create Work Board tickets for course/scenario assignments that
an admin already made before the Work Board auto-generation hooks existed (or that
slipped through, since those hooks are best-effort and non-fatal).

Each ticket created here:
  - has a plain, factual title and description (no generated copy) stating who was
    assigned and by whom
  - is assigned to the rep who received the course/scenario (one ticket per rep)
  - links to the admin-facing page where that assignment's progress can be tracked
  - is created with status "todo" and does NOT push an assignment notification,
    since this is historical bookkeeping, not a new assignment

Dry-run by default (lists what would be created). Pass --execute to write.

Usage (from apps/api):

  python scripts/backfill_work_board_items.py
  python scripts/backfill_work_board_items.py --execute
  python scripts/backfill_work_board_items.py --org-id <uuid> --execute
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import List, Optional
from uuid import UUID

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.bootstrap_paths import ensure_app_paths  # noqa: E402

ensure_app_paths()

from sqlalchemy import and_  # noqa: E402
from sqlalchemy.exc import IntegrityError  # noqa: E402

from app.database import get_db_session  # noqa: E402
from app.features.auth.role_model import is_admin_role  # noqa: E402
from app.models.hatch_courses import HatchCourse  # noqa: E402
from app.models.hatch_enrollments import HatchEnrollment  # noqa: E402
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment  # noqa: E402
from app.models.playground_scenarios import PlaygroundScenario  # noqa: E402
from app.models.profiles import Profile  # noqa: E402
from app.models.work_board import WorkBoardItem  # noqa: E402

COURSE_PROGRESS_URL = "/hatch/admin/progress"
SCENARIO_PROGRESS_URL = "/team/results"


def _display_name(profile: Optional[Profile]) -> str:
    if not profile:
        return "an admin"
    return profile.full_name or profile.email or "an admin"


def _fallback_admin_id(db, organization_id: UUID) -> Optional[UUID]:
    profiles = db.query(Profile).filter(Profile.organization_id == organization_id).all()
    admin = next((p for p in profiles if is_admin_role(p.role)), None)
    return admin.id if admin else None


def _find_course_candidates(db, org_ids: Optional[List[UUID]]):
    """Enrollments with no matching course_assignment work item yet."""
    query = (
        db.query(HatchEnrollment, HatchCourse, Profile)
        .join(HatchCourse, HatchEnrollment.course_id == HatchCourse.id)
        .join(Profile, HatchEnrollment.user_id == Profile.id)
        .outerjoin(
            WorkBoardItem,
            and_(
                WorkBoardItem.source_enrollment_id == HatchEnrollment.id,
                WorkBoardItem.kind == "course_assignment",
            ),
        )
        .filter(WorkBoardItem.id.is_(None))
    )
    if org_ids:
        query = query.filter(HatchEnrollment.organization_id.in_(org_ids))
    return query.all()


def _find_scenario_candidates(db, org_ids: Optional[List[UUID]]):
    """Scenario assignments with no matching scenario_assignment work item yet."""
    query = (
        db.query(PlaygroundScenarioAssignment, PlaygroundScenario, Profile)
        .join(PlaygroundScenario, PlaygroundScenarioAssignment.scenario_id == PlaygroundScenario.id)
        .join(Profile, PlaygroundScenarioAssignment.user_id == Profile.id)
        .outerjoin(
            WorkBoardItem,
            and_(
                WorkBoardItem.source_assignment_id == PlaygroundScenarioAssignment.id,
                WorkBoardItem.kind == "scenario_assignment",
            ),
        )
        .filter(WorkBoardItem.id.is_(None))
    )
    if org_ids:
        query = query.filter(PlaygroundScenarioAssignment.organization_id.in_(org_ids))
    return query.all()


def _parse_org_ids(raw: Optional[List[str]]) -> Optional[List[UUID]]:
    if not raw:
        return None
    return [UUID(str(v).strip()) for v in raw]


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Backfill Work Board tickets for existing course/scenario assignments"
    )
    parser.add_argument(
        "--execute", action="store_true", help="Actually create tickets (default: dry-run)"
    )
    parser.add_argument(
        "--org-id",
        action="append",
        dest="org_ids",
        metavar="UUID",
        help="Restrict to this organization UUID (repeatable)",
    )
    args = parser.parse_args()
    org_ids = _parse_org_ids(args.org_ids)

    created = 0
    skipped = 0

    with get_db_session() as db:
        course_rows = _find_course_candidates(db, org_ids)
        scenario_rows = _find_scenario_candidates(db, org_ids)

        print(f"Found {len(course_rows)} course enrollment(s) without a work board ticket.")
        print(f"Found {len(scenario_rows)} scenario assignment(s) without a work board ticket.\n")

        if not args.execute:
            for enrollment, course, rep in course_rows:
                print(f'  [course]   {rep.full_name or rep.email} -> "{course.title}"')
            for assignment, scenario, rep in scenario_rows:
                print(f'  [scenario] {rep.full_name or rep.email} -> "{scenario.title}"')
            print("\nDry-run only — re-run with --execute to create these tickets.")
            return 0

        for enrollment, course, rep in course_rows:
            admin_id = course.created_by or _fallback_admin_id(db, enrollment.organization_id)
            if not admin_id:
                skipped += 1
                print(
                    f"  skip course ticket for {rep.full_name or rep.email}: no admin found in org"
                )
                continue
            admin = db.query(Profile).filter(Profile.id == admin_id).first()
            item = WorkBoardItem(
                organization_id=enrollment.organization_id,
                kind="course_assignment",
                title=f'Complete course: "{course.title}"',
                description=(
                    f"{_display_name(rep)} was assigned this course by {_display_name(admin)}. "
                    f"Track their completion progress on the Team progress page."
                ),
                status="todo",
                assignee_id=rep.id,
                created_by=admin_id,
                source_course_id=course.id,
                source_enrollment_id=enrollment.id,
                action_url=COURSE_PROGRESS_URL,
                action_label="Track progress",
                auto_generated=True,
            )
            db.add(item)
            try:
                db.flush()
                created += 1
            except IntegrityError:
                db.rollback()
                skipped += 1

        for assignment, scenario, rep in scenario_rows:
            admin_id = assignment.assigned_by_user_id or _fallback_admin_id(
                db, assignment.organization_id
            )
            if not admin_id:
                skipped += 1
                print(
                    f"  skip scenario ticket for {rep.full_name or rep.email}: no admin found in org"
                )
                continue
            admin = db.query(Profile).filter(Profile.id == admin_id).first()
            item = WorkBoardItem(
                organization_id=assignment.organization_id,
                kind="scenario_assignment",
                title=f'Complete training scenario: "{scenario.title}"',
                description=(
                    f"{_display_name(rep)} was assigned this training scenario by {_display_name(admin)}. "
                    f"Track their completion progress on the Team results page."
                ),
                status="todo",
                assignee_id=rep.id,
                created_by=admin_id,
                source_scenario_id=scenario.id,
                source_assignment_id=assignment.id,
                action_url=SCENARIO_PROGRESS_URL,
                action_label="Track progress",
                auto_generated=True,
            )
            db.add(item)
            try:
                db.flush()
                created += 1
            except IntegrityError:
                db.rollback()
                skipped += 1

    print(f"\nCreated {created} ticket(s), skipped {skipped}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
