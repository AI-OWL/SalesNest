"""Micro-drill triggers, Kota automations, and auto briefs. Same pattern as morning_huddle."""

from __future__ import annotations

import logging
import os
import threading
import time
from datetime import timedelta
from typing import Optional

from sqlalchemy import text

from app.core.config import settings
from app.core.database import get_db_session

logger = logging.getLogger(__name__)

_started = False
_LOCK_KEY = 0x41444D494E  # "ADMIN"
_INTERVAL_SECONDS = 300


def start_admin_portal_scheduler() -> None:
    global _started
    if _started or not settings.ADMIN_PORTAL_SCHEDULER_ENABLED:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="admin-portal-scheduler", daemon=True).start()


def actor(db, org_id, user_id):
    """Auth for a background run, or None once that person no longer administers the org."""
    from app.features.auth.context import AuthContext
    from app.features.auth.role_model import is_admin_role, normalize_role
    from app.models.profiles import Profile

    profile = db.get(Profile, user_id) if user_id else None
    if not profile or not is_admin_role(profile.role):
        return None
    role = normalize_role(profile.role)
    if profile.organization_id != org_id:
        linked = db.execute(
            text(
                "SELECT 1 FROM organizations o WHERE o.id = :org AND ((o.parent_id = :home AND :own) "
                "OR EXISTS (SELECT 1 FROM user_tenant_roles r WHERE r.user_id = :u "
                "AND r.tenant_id = :org AND r.role IN ('manager', 'owner')))"
            ),
            {"org": org_id, "home": profile.organization_id, "own": role == "owner", "u": user_id},
        ).first()
        if not linked:
            return None
    return AuthContext(user_id, org_id, role, profile.email or "", profile, profile.organization_id)


def triggered_skill(skills: dict[str, int], triggers) -> Optional[str]:
    """The lowest-scoring skill that crossed its trigger."""
    hits = [t.skill_id for t in triggers if t.enabled and skills.get(t.skill_id, 101) < t.below]
    return min(hits, key=skills.get, default=None)


def run_triggers(auth) -> int:
    from . import service as svc

    made = []
    with get_db_session() as db:
        c = svc.context(db, auth)
        triggers = c.prefs.automation_rules.drill_triggers
        now = svc.now_utc()
        # Only calls from the last two days, so enabling a rule doesn't flood reps.
        calls = svc.load_activity(c, list(c.reps), now - timedelta(days=2), now, "real")
        seen = {
            r["source_call_id"]
            for r in svc.q(
                db,
                "SELECT source_call_id FROM drill_assignments WHERE org_id = :org "
                "AND source_type = 'micro_drill' AND created_at > now() - interval '3 days'",
                org=c.org_id,
            )
        }
        for a in calls:
            skill = triggered_skill(a.skills, triggers)
            if not skill or a.id in seen:
                continue
            note = f"{svc.SKILLS[skill]} scored {a.skills[skill]} on a recent call"
            ids, scenario_id, title = svc.assign(
                c, [a.rep_id], skill=skill, source="micro_drill", note=note, call_id=a.id
            )
            if ids:
                svc.audit(
                    c,
                    "assignment.auto",
                    f"Auto-assigned “{title}” to {c.reps[a.rep_id].name}",
                    a.rep_id,
                )
                made.append((scenario_id, title))
    for scenario_id, title in dict(made).items():
        svc.sync_board(c, scenario_id, title)
    return len(made)


def run_briefs(auth, lead_hours: int) -> int:
    from . import kota
    from . import service as svc

    with get_db_session() as db:
        c = svc.context(db, auth)
        if not c.sees_all:
            return 0
        have = {
            r["event_id"]
            for r in svc.q(
                db,
                "SELECT event_id FROM precall_briefs WHERE org_id = :org AND meeting_at > now()",
                org=c.org_id,
            )
        }
    until = svc.now_utc() + timedelta(hours=lead_hours)
    meetings = kota.upcoming(auth, lead_hours // 24 + 2)
    todo = [m for m in meetings if m["starts_at"] <= until and m["event_id"] not in have][:5]
    for m in todo:
        kota._write_brief(auth, m)
    return len(todo)


def run_once() -> None:
    from . import kota
    from . import service as svc
    from .schemas import AutomationRules

    with get_db_session() as db:
        if not db.execute(text("SELECT to_regclass('workspace_settings')")).scalar():
            return
        orgs = [
            (
                actor(db, r["org_id"], r["updated_by"]),
                AutomationRules.model_validate(r["automation_rules"]),
            )
            for r in svc.q(
                db,
                "SELECT org_id, updated_by, automation_rules FROM workspace_settings "
                "WHERE automation_rules <> '{}'::jsonb",
            )
        ]
        due = []
        for r in svc.q(
            db,
            "SELECT id, org_id, user_id FROM kota_automations "
            "WHERE enabled AND next_run_at <= now() ORDER BY next_run_at LIMIT 20",
        ):
            who = actor(db, r["org_id"], r["user_id"])
            if who:
                due.append((who, r["id"]))
            else:
                svc.run(
                    db,
                    "UPDATE kota_automations SET enabled = false, "
                    "last_error = 'Owner no longer administers this workspace' WHERE id = :id",
                    id=r["id"],
                )

    jobs = [(kota.run_automation, who, aid) for who, aid in due]
    for who, rules in orgs:
        if not who:
            continue
        if any(t.enabled for t in rules.drill_triggers):
            jobs.append((run_triggers, who))
        if rules.auto_briefs and settings.OPENAI_API_KEY:
            jobs.append((run_briefs, who, rules.brief_lead_hours))
    for fn, *args in jobs:
        try:
            fn(*args)
        except Exception:
            logger.exception("admin portal job %s failed for org=%s", fn.__name__, args[0].org_id)


def _loop() -> None:
    from app.core.database import engine

    time.sleep(60)
    while True:
        try:
            with engine.connect() as conn, conn.begin():
                if conn.execute(
                    text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": _LOCK_KEY}
                ).scalar():
                    run_once()
        except Exception:
            logger.exception("admin portal scheduler run failed")
        time.sleep(_INTERVAL_SECONDS)
