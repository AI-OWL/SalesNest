"""
Weekly training-time deficit sweep.

Iterates every organization that currently has at least one active Hatch
enrollment (status ``enrolled`` or ``in_progress``) and calls
``check_training_deficits`` for each, which emits admin notifications for any
rep who fell short of their weekly assigned training minutes.

Designed to be invoked once a week (e.g. Mondays at 09:00 UTC) from an
external scheduler such as system cron, Render Cron, Fly Machines schedule,
Kubernetes CronJob, GitHub Actions, etc.

Invocation paths:
  - HTTP (preferred for hosted environments):
        POST /internal/jobs/weekly-deficit-check
        Header: X-Internal-Job-Token: <settings.INTERNAL_JOB_TOKEN>
  - CLI:
        python -m app.jobs.weekly_deficit_check
"""

from __future__ import annotations

import logging
import sys
from typing import Any, Dict, List

from app.database import get_db_session
from app.features.hatch_admin.notification_service import check_training_deficits
from app.models.hatch_enrollments import HatchEnrollment

logger = logging.getLogger(__name__)

# How many minutes of training each rep is expected to log per week.
DEFAULT_ASSIGNED_MINUTES_PER_WEEK = 60


def run_weekly_training_deficit_check(
    assigned_minutes_per_week: int = DEFAULT_ASSIGNED_MINUTES_PER_WEEK,
) -> Dict[str, Any]:
    """
    Run the weekly deficit sweep across every active organization.

    Returns a summary dict suitable for logging and JSON HTTP responses::

        {
          "ok": true,
          "orgs_scanned": 7,
          "orgs_flagged": 3,
          "orgs_failed": 0,
          "assigned_minutes_per_week": 60,
          "failed_org_ids": []
        }

    The function never raises for per-org failures — those are caught,
    logged, and surfaced via the ``orgs_failed`` count so cron can alert on
    non-zero failure counts without losing partial progress.
    """
    summary: Dict[str, Any] = {
        "ok": True,
        "orgs_scanned": 0,
        "orgs_flagged": 0,
        "orgs_failed": 0,
        "assigned_minutes_per_week": assigned_minutes_per_week,
        "failed_org_ids": [],
    }
    failed: List[str] = []

    try:
        with get_db_session() as db:
            org_rows = (
                db.query(HatchEnrollment.organization_id)
                .filter(
                    HatchEnrollment.status.in_(["enrolled", "in_progress"]),
                    HatchEnrollment.organization_id.isnot(None),
                )
                .distinct()
                .all()
            )
            org_ids = [row[0] for row in org_rows if row[0] is not None]
            summary["orgs_scanned"] = len(org_ids)
            logger.info(
                "weekly_training_deficit_check: scanning %d org(s) "
                "(assigned_minutes_per_week=%d)",
                len(org_ids),
                assigned_minutes_per_week,
            )

            for org_id in org_ids:
                try:
                    created = check_training_deficits(
                        db,
                        organization_id=org_id,
                        assigned_minutes_per_week=assigned_minutes_per_week,
                    )
                    if created:
                        summary["orgs_flagged"] += 1
                except Exception:
                    failed.append(str(org_id))
                    logger.exception(
                        "weekly_training_deficit_check failed for org=%s", org_id
                    )

            db.commit()
    except Exception:
        logger.exception("weekly_training_deficit_check job crashed")
        summary["ok"] = False

    summary["orgs_failed"] = len(failed)
    summary["failed_org_ids"] = failed
    logger.info("weekly_training_deficit_check summary: %s", summary)
    return summary


def _main() -> int:
    import json

    result = run_weekly_training_deficit_check()
    print(json.dumps(result, default=str, indent=2))
    return 0 if result.get("ok") and not result.get("orgs_failed") else 1


if __name__ == "__main__":
    sys.exit(_main())
