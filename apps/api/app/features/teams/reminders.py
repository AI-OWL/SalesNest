"""Due-soon and overdue assignment reminders (idempotent via dedupe_key)."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.database import get_db_session
from app.models.teams import Team, TeamAssignment, TeamMember

from . import notifications as notif
from .service import TeamsService

logger = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def run_team_reminders(db: Session | None = None) -> dict:
    """Scan open assignments; notify incomplete members. Safe to overlap."""

    def _run(session: Session) -> dict:
        now = _now()
        window_end = now + timedelta(hours=24)
        svc = TeamsService()
        due_24h = 0
        overdue = 0

        assignments = (
            session.query(TeamAssignment, Team)
            .join(Team, Team.id == TeamAssignment.team_id)
            .filter(
                TeamAssignment.deleted_at.is_(None),
                Team.archived_at.is_(None),
                TeamAssignment.due_at.isnot(None),
            )
            .all()
        )
        for assignment, team in assignments:
            members = (
                session.query(TeamMember)
                .filter(TeamMember.team_id == team.id, TeamMember.removed_at.is_(None))
                .all()
            )
            for m in members:
                if svc._assignment_complete_for_user(session, assignment, m.user_id):
                    continue
                due = assignment.due_at
                if due is None:
                    continue
                if due.tzinfo is None:
                    due = due.replace(tzinfo=timezone.utc)
                if due < now:
                    if notif.notify_assignment_due(
                        session,
                        user_id=m.user_id,
                        team_id=team.id,
                        assignment_id=assignment.id,
                        title=assignment.title,
                        overdue=True,
                    ):
                        overdue += 1
                elif due <= window_end:
                    if notif.notify_assignment_due(
                        session,
                        user_id=m.user_id,
                        team_id=team.id,
                        assignment_id=assignment.id,
                        title=assignment.title,
                        overdue=False,
                    ):
                        due_24h += 1
        return {"due_24h": due_24h, "overdue": overdue}

    if db is not None:
        return _run(db)
    with get_db_session() as session:
        return _run(session)
