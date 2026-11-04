#!/usr/bin/env python3
"""
Rewrite Hatch course copy to remove dash punctuation (existing courses).

Dry-run (default): report how many rows would change — no DB writes.

  cd apps/api && PYTHONPATH=. python3 scripts/backfill_hatch_human_copy.py

Apply (writes):

  PYTHONPATH=. python3 scripts/backfill_hatch_human_copy.py --apply

Scope:

  PYTHONPATH=. python3 scripts/backfill_hatch_human_copy.py --apply --org-id <uuid>
  PYTHONPATH=. python3 scripts/backfill_hatch_human_copy.py --apply --course-id <uuid>
  PYTHONPATH=. python3 scripts/backfill_hatch_human_copy.py --apply --limit 5
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Optional
from uuid import UUID

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy.orm import joinedload  # noqa: E402

from app.database import get_db_session  # noqa: E402
from app.lib.hatch_human_copy import humanize_hatch_course_tree  # noqa: E402
from app.models.hatch_courses import HatchCourse  # noqa: E402
from app.models.hatch_modules import HatchModule  # noqa: E402


def _parse_uuid(raw: Optional[str], label: str) -> Optional[UUID]:
    if not raw or not str(raw).strip():
        return None
    try:
        return UUID(str(raw).strip())
    except ValueError as exc:
        raise SystemExit(f"Invalid {label}: {raw}") from exc


def main() -> None:
    parser = argparse.ArgumentParser(description="Backfill Hatch human copy (no hyphens/dashes).")
    parser.add_argument("--apply", action="store_true", help="Write changes (default is dry-run).")
    parser.add_argument("--org-id", default="", help="Limit to one organization UUID.")
    parser.add_argument("--course-id", default="", help="Limit to one course UUID.")
    parser.add_argument("--limit", type=int, default=0, help="Max courses to process (0 = all).")
    args = parser.parse_args()

    org_id = _parse_uuid(args.org_id, "org-id")
    course_id = _parse_uuid(args.course_id, "course-id")

    totals = {"courses": 0, "modules": 0, "blocks": 0, "trees": 0}
    scanned = 0

    with get_db_session() as db:
        q = (
            db.query(HatchCourse)
            .options(
                joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks),
            )
            .order_by(HatchCourse.updated_at.desc())
        )
        if org_id:
            q = q.filter(HatchCourse.organization_id == org_id)
        if course_id:
            q = q.filter(HatchCourse.id == course_id)

        courses = q.all()
        if args.limit and args.limit > 0:
            courses = courses[: args.limit]

        for course in courses:
            scanned += 1
            stats = humanize_hatch_course_tree(course)
            if stats["courses"] or stats["modules"] or stats["blocks"]:
                totals["trees"] += 1
                totals["courses"] += stats["courses"]
                totals["modules"] += stats["modules"]
                totals["blocks"] += stats["blocks"]
                print(
                    f"{'APPLY' if args.apply else 'DRY'} course={course.id} "
                    f"title={course.title!r} "
                    f"changes={stats}"
                )

        if args.apply:
            db.commit()
        else:
            db.rollback()

    mode = "Applied" if args.apply else "Would update"
    print(
        f"{mode}: {totals['trees']} course trees scanned={scanned} "
        f"(courses={totals['courses']} modules={totals['modules']} blocks={totals['blocks']})"
    )
    if not args.apply and totals["trees"]:
        print("Re-run with --apply to persist.")


if __name__ == "__main__":
    main()
