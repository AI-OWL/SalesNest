"""Digest access, schedules, idempotent generation, and scheduled runs."""

from __future__ import annotations

import logging
import time as clock
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from typing import Optional
from uuid import UUID
from zoneinfo import ZoneInfo

from app.core.database import get_db_session
from app.features.admin_portal import service as svc
from app.features.admin_portal.service import Ctx, ids, js, one, q, run
from app.features.analytics_hub import data as hub
from app.features.analytics_v2.metrics import as_utc
from app.features.analytics_v2.scope import load_org
from app.features.analytics_v2.timezone_util import org_timezone_name, zone_for_org
from app.features.auth.context import AuthContext
from app.features.auth.role_model import normalize_role
from app.features.owner_portfolio.tenancy import is_shared_onboarding_placeholder, is_unit_in_group

from . import aggregator, deliveries
from . import schemas as s
from . import synthesizer

logger = logging.getLogger(__name__)

DEFAULT_TZ = "America/New_York"
DEFAULT_HOURS = {"morning": 8, "evening": 18}
GRACE = timedelta(hours=3)  # skip a slot missed by a long outage
STALE_S = 300  # longer than a full generation, so a live claim is never taken over
RETRY_S = 600
MAX_ATTEMPTS = 3
CRON_BUDGET_S = 45


@dataclass
class Audience:
    org_id: UUID
    user_id: Optional[UUID]  # None for the shared admin digest
    scope: str
    allowed: Optional[frozenset[UUID]] = None

    @property
    def where(self) -> str:
        who = "user_id IS NULL" if self.user_id is None else "user_id = :u"
        return f"org_id = :org AND {who} AND role_scope = :scope"

    @property
    def p(self) -> dict:
        return {"org": self.org_id, "u": self.user_id, "scope": self.scope}

    def can_read(self, row: dict) -> bool:
        return self.allowed is None or set(row["scope_rep_ids"]) <= self.allowed


def audience(db, auth) -> Audience:
    if auth.org_id is None or is_shared_onboarding_placeholder(auth.org_id):
        raise PermissionError("Finish setting up your workspace first")
    role = normalize_role(auth.role)
    if role == "salesrep":
        return Audience(auth.org_id, auth.user_id, "rep")
    if role not in ("admin", "owner"):
        raise PermissionError("Digests aren't available for this account")
    _, allowed = svc.visible_reps(db, auth.org_id, auth.user_id, role)
    if allowed is None:
        return Audience(auth.org_id, None, "admin")
    return Audience(auth.org_id, auth.user_id, "manager", allowed)


def actor(db, org_id: UUID, user_id: UUID) -> Optional[AuthContext]:
    """Auth for a background run, or None once that person has lost access to the org."""
    from app.features.auth.store_access import has_store_grant
    from app.models.profiles import Profile

    p = db.get(Profile, user_id)
    if not p or not p.organization_id:
        return None
    role, home = normalize_role(p.role), p.organization_id
    if home != org_id and not (
        (role == "owner" and is_unit_in_group(db, home, org_id))
        or (role == "admin" and has_store_grant(db, user_id, org_id))
    ):
        return None
    return AuthContext(user_id, org_id, role, p.email or "", p, home)


def recipients(db, aud: Audience) -> list[AuthContext]:
    if aud.user_id:
        who = actor(db, aud.org_id, aud.user_id)
        return [who] if who else []
    out = []
    for r in q(
        db,
        """SELECT id FROM profiles p WHERE role IN ('admin', 'manager', 'owner')
             AND (organization_id = :org OR EXISTS (SELECT 1 FROM user_tenant_roles r
                  WHERE r.user_id = p.id AND r.tenant_id = :org))
           ORDER BY (organization_id = :org) DESC, created_at LIMIT 50""",
        org=aud.org_id,
    ):
        who = actor(db, aud.org_id, r["id"])
        if who and audience(db, who).scope == "admin":
            out.append(who)
    return out


# --- reading ---


def _out(db, rows: list[dict]) -> list[s.DigestOut]:
    sent = defaultdict(list)
    if rows:
        for r in q(
            db,
            "SELECT * FROM digest_deliveries WHERE digest_id = ANY(CAST(:i AS uuid[])) "
            "ORDER BY sent_at",
            i=ids(r["id"] for r in rows),
        ):
            sent[r["digest_id"]].append(r)
    out = []
    for r in rows:
        r = {**r, "metrics": r["metrics_json"], "sections": r["sections_json"]}
        if r["status"] == "generating" and _abandoned(r):
            r.update(status="failed", error_message="Generation was interrupted. Try again.")
        out.append(s.DigestOut(**r, deliveries=sent[r["id"]]))
    return out


def _abandoned(r: dict) -> bool:
    return as_utc(r["claimed_at"]) < svc.now_utc() - timedelta(seconds=STALE_S)


def _rows(db, aud: Audience, limit: int, cadence: Optional[str] = None) -> list[dict]:
    extra = " AND cadence = :c" if cadence else ""
    p = {**aud.p, "n": limit, "c": cadence}
    if aud.allowed is not None:
        extra += " AND scope_rep_ids <@ CAST(:a AS uuid[])"
        p["a"] = ids(aud.allowed)
    return q(
        db,
        f"SELECT * FROM daily_digests WHERE {aud.where}{extra} "
        "ORDER BY digest_date DESC, created_at DESC LIMIT :n",
        **p,
    )


def _zone(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except Exception:
        return ZoneInfo(DEFAULT_TZ)


def _default_tz(db, org_id: UUID) -> str:
    return org_timezone_name(load_org(db, org_id), DEFAULT_TZ)


def _tz_for(db, aud: Audience, cadence: str) -> ZoneInfo:
    row = one(
        db,
        f"SELECT timezone FROM digest_schedules WHERE {aud.where} AND cadence = :c",
        c=cadence,
        **aud.p,
    )
    return _zone(row["timezone"] if row else _default_tz(db, aud.org_id))


def latest(auth, cadence: str) -> s.LatestDigestOut:
    with get_db_session() as db:
        aud = audience(db, auth)
        rows = _out(db, _rows(db, aud, 1, cadence))
        return s.LatestDigestOut(
            digest=rows[0] if rows else None,
            today=svc.now_utc().astimezone(_tz_for(db, aud, cadence)).date(),
            can_force=aud.scope != "rep",
        )


def history(auth, limit: int) -> list[s.DigestOut]:
    with get_db_session() as db:
        return _out(db, _rows(db, audience(db, auth), limit))


# --- schedules ---


def _schedule(r: dict) -> s.ScheduleOut:
    return s.ScheduleOut(**r, channels=r["channels_json"])


def list_schedules(auth) -> s.ScheduleListOut:
    """Creates the caller's two schedules, switched off, the first time they're read."""
    with get_db_session() as db:
        aud = audience(db, auth)
        sql = f"SELECT * FROM digest_schedules WHERE {aud.where} ORDER BY cadence DESC"
        rows = q(db, sql, **aud.p)
        if len(rows) < 2:
            tz = _default_tz(db, aud.org_id)
            for cadence, hour in DEFAULT_HOURS.items():
                run(
                    db,
                    (
                        """INSERT INTO digest_schedules AS x (org_id, user_id, role_scope, cadence,
                           timezone, run_hour)
                       VALUES (:org, CAST(:u AS uuid), :scope, :c, :tz, :h)
                       ON CONFLICT (org_id, user_id, cadence) WHERE user_id IS NOT NULL
                       DO UPDATE SET role_scope = EXCLUDED.role_scope, enabled = false,
                           slack_channel_id = NULL, updated_at = now()
                       WHERE x.role_scope <> EXCLUDED.role_scope"""
                        if aud.user_id
                        else """INSERT INTO digest_schedules (org_id, user_id, role_scope, cadence,
                           timezone, run_hour)
                       VALUES (:org, CAST(:u AS uuid), :scope, :c, :tz, :h)
                       ON CONFLICT DO NOTHING"""
                    ),
                    c=cadence,
                    tz=tz,
                    h=hour,
                    **aud.p,
                )
            rows = q(db, sql, **aud.p)
        target = deliveries.slack_target(deliveries.slack_for(db, aud.org_id), aud.scope)
        return s.ScheduleListOut(
            schedules=[_schedule(r) for r in rows],
            email_available=deliveries.email_available(),
            slack_available=target is not None,
            slack_target=target or ("channel" if aud.scope == "admin" else "dm"),
        )


def update_schedule(auth, schedule_id: UUID, body: s.ScheduleUpdate) -> s.ScheduleOut:
    with get_db_session() as db:
        aud = audience(db, auth)
        row = one(
            db,
            f"SELECT * FROM digest_schedules WHERE id = :id AND {aud.where}",
            id=schedule_id,
            **aud.p,
        )
        if not row:
            raise LookupError("Schedule not found")
        if body.slack_channel_id and aud.scope != "admin":
            raise PermissionError("Personal digests are sent to you directly in Slack")
        added = set(body.channels) - set(row["channels_json"])
        if "email" in added and not deliveries.email_available():
            raise ValueError("Email isn't configured on this server")
        if "slack" in body.channels:
            target = deliveries.slack_target(deliveries.slack_for(db, aud.org_id), aud.scope)
            if "slack" in added and not target:
                raise ValueError("Slack isn't connected for this workspace")
            if target == "channel" and not body.slack_channel_id and body.enabled:
                raise ValueError("Enter a Slack channel ID")
        row = one(
            db,
            """UPDATE digest_schedules SET timezone = :tz, run_hour = :h,
                   channels_json = CAST(:ch AS jsonb), slack_channel_id = :sl, enabled = :on,
                   updated_at = now() WHERE id = :id RETURNING *""",
            id=schedule_id,
            tz=body.timezone,
            h=body.run_hour,
            ch=js(body.channels),
            sl=body.slack_channel_id,
            on=body.enabled,
        )
        return _schedule(row)


# --- generation ---


def _claim(db, aud: Audience, w: aggregator.Window, *, force=False, auto=False, before=None):
    """(row, won). Only the caller that wins generates.

    `before` lets a scheduled run replace a digest someone generated early by hand.
    """
    target = (
        "(org_id, user_id, cadence, digest_date)"
        if aud.user_id
        else "(org_id, cadence, digest_date) WHERE user_id IS NULL"
    )
    retry = (
        "AND d.attempts < :max AND d.claimed_at < now() - make_interval(secs => :retry)"
        if auto
        else ""
    )
    row = one(
        db,
        f"""INSERT INTO daily_digests AS d (org_id, user_id, role_scope, cadence, digest_date,
                window_start, window_end, scope_rep_ids)
            VALUES (:org, CAST(:u AS uuid), :scope, :c, :day, :s, :e, CAST(:reps AS uuid[]))
            ON CONFLICT {target} DO UPDATE SET role_scope = EXCLUDED.role_scope,
                window_start = EXCLUDED.window_start, window_end = EXCLUDED.window_end,
                scope_rep_ids = EXCLUDED.scope_rep_ids, status = 'generating',
                metrics_json = '{{}}', sections_json = '[]', model_used = NULL,
                error_message = NULL, delivered_at = NULL, created_at = now(),
                claimed_at = clock_timestamp(),
                attempts = CASE WHEN d.status IN ('failed', 'generating') THEN d.attempts + 1 ELSE 1 END
            WHERE d.role_scope <> EXCLUDED.role_scope
               OR (d.status = 'generating'
                   AND d.claimed_at < now() - make_interval(secs => :stale) {retry})
               OR (d.status = 'failed' {retry})
               OR (d.status IN ('ready', 'delivered') AND (:force
                   OR (d.status = 'ready' AND d.claimed_at < CAST(:before AS timestamptz))))
            RETURNING *""",
        c=w.cadence,
        day=w.day,
        s=w.start,
        e=w.end,
        reps=ids(aud.allowed or ()),
        force=force,
        before=before,
        stale=STALE_S,
        max=MAX_ATTEMPTS,
        retry=RETRY_S,
        **aud.p,
    )
    if row:
        return row, True
    who = "user_id = :u" if aud.user_id else "user_id IS NULL"
    return (
        one(
            db,
            f"SELECT * FROM daily_digests WHERE org_id = :org AND {who} AND cadence = :c AND digest_date = :day",
            c=w.cadence,
            day=w.day,
            **aud.p,
        ),
        False,
    )


def _rep_ctx(db, auth) -> Ctx:
    org = load_org(db, auth.org_id)
    me = {m.id: m for m in hub.load_roster(db, [auth.org_id], only=auth.user_id)}
    return Ctx(
        db,
        auth.org_id,
        auth.user_id,
        "salesrep",
        org.name,
        zone_for_org(org),
        "personal_only",
        frozenset(me),
        svc.load_settings(db, auth.org_id),
        me,
        {},
        {},
    )


def _build(auth, aud: Audience, w: aggregator.Window, claim: dict) -> None:
    try:
        live, down = ([], False)
        if aud.scope == "rep":
            live, down = aggregator.personal_meetings(aud.org_id, auth.user_id, w.meetings)
        with get_db_session() as db:
            if aud.scope == "rep":
                c = _rep_ctx(db, auth)
                d = aggregator.rep_digest(c, w, auth.email, live, down)
            else:
                c = svc.context(db, auth)
                if c.allowed != aud.allowed:
                    raise PermissionError("Access changed during generation")
                d = aggregator.team_digest(c, w)
        if d.new_drill:
            svc.sync_board(c, *d.new_drill)
        model = synthesizer.synthesize(d.sections, d.metrics, aud.scope)
        with get_db_session() as db:
            deliveries.save(db, claim, d.metrics, d.sections, model)
    except Exception as e:
        logger.exception("digest %s failed for org=%s", claim["id"], aud.org_id)
        with get_db_session() as db:
            deliveries.fail(
                db, claim, f"We couldn't build this digest ({type(e).__name__}). Try again."
            )


def _load(digest_id: UUID) -> s.DigestOut:
    with get_db_session() as db:
        return _out(db, q(db, "SELECT * FROM daily_digests WHERE id = :id", id=digest_id))[0]


def generate(auth, cadence: str, force: bool = False) -> s.GenerateOut:
    """Builds today's digest for viewing. Only scheduled runs send it out."""
    now = svc.now_utc()
    with get_db_session() as db:
        aud = audience(db, auth)
        if force and aud.scope == "rep":
            raise PermissionError("Only admins can regenerate a digest")
        tz = _tz_for(db, aud, cadence)
        w = aggregator.window_for(cadence, now.astimezone(tz).date(), tz, now)
        row, won = _claim(db, aud, w, force=force)
        if not won:
            if not aud.can_read(row):
                raise PermissionError(
                    "Your team access changed. Refresh to rebuild today's digest."
                )
            return s.GenerateOut(digest=_out(db, [row])[0], created=False)
    _build(auth, aud, w, row)
    return s.GenerateOut(digest=_load(row["id"]), created=True)


# --- scheduled runs ---


def due_slot(tz_name: str, hour: int, now: datetime) -> Optional[datetime]:
    """The local slot that is due now, looking back across midnight for late slots."""
    tz = _zone(tz_name)
    today = now.astimezone(tz).date()
    for day in (today, today - timedelta(days=1)):
        slot = datetime.combine(day, time(hour), tz)
        if timedelta(0) <= now - as_utc(slot) < GRACE:
            return slot
    return None


def _run_schedule(sch: dict, slot: datetime, now: datetime) -> str:
    with get_db_session() as db:
        if sch["user_id"]:
            who = actor(db, sch["org_id"], sch["user_id"])
            aud = audience(db, who) if who else None
            people = [who] if aud and aud.scope == sch["role_scope"] else []
        else:
            aud = Audience(sch["org_id"], None, "admin")
            people = recipients(db, aud)
        if not people:
            run(
                db,
                "UPDATE digest_schedules SET enabled = false, updated_at = now() WHERE id = :id",
                id=sch["id"],
            )
            return "skipped"
        w = aggregator.window_for(sch["cadence"], slot.date(), slot.tzinfo, now)
        row, won = _claim(db, aud, w, auto=True, before=as_utc(slot))
    if won:
        _build(people[0], aud, w, row)
        d = _load(row["id"])
        if d.status == "failed":
            return "failed"
    elif row["status"] == "ready" and aud.can_read(row):
        with get_db_session() as db:
            d = _out(db, [row])[0]
    else:
        return "skipped"
    if d.status == "ready":
        deliveries.deliver(
            d, sch["channels_json"], sch["slack_channel_id"], {p.user_id: p.email for p in people}
        )
    return "generated" if won else "skipped"


def run_due(now: Optional[datetime] = None, budget: float = CRON_BUDGET_S) -> s.CronRunOut:
    now = now or svc.now_utc()
    out, started = s.CronRunOut(), clock.monotonic()
    with get_db_session() as db:
        # ponytail: scans every enabled schedule; store next_run_at past ~50k schedules.
        due = [
            (r, slot)
            for r in q(db, "SELECT * FROM digest_schedules WHERE enabled ORDER BY run_hour, id")
            if (slot := due_slot(r["timezone"], r["run_hour"], now))
        ]
        if not due:
            return out
        settled = {
            (r["org_id"], r["user_id"], r["cadence"], r["digest_date"])
            for r in q(
                db,
                """SELECT org_id, user_id, cadence, digest_date FROM daily_digests
                   WHERE digest_date >= :d AND (status = 'delivered'
                       OR (status = 'ready' AND sections_json = '[]'::jsonb
                           AND claimed_at > now() - interval '1 hour')
                       OR (status IN ('failed', 'generating') AND attempts >= :max))""",
                d=min(slot.date() for _, slot in due),
                max=MAX_ATTEMPTS,
            )
        }
    out.due = len(due)
    for i, (sch, slot) in enumerate(due):
        if (sch["org_id"], sch["user_id"], sch["cadence"], slot.date()) in settled:
            out.skipped += 1
            continue
        if clock.monotonic() - started > budget:
            out.remaining = len(due) - i
            break
        try:
            result = _run_schedule(sch, slot, now)
        except Exception:
            logger.exception("digest schedule %s failed", sch["id"])
            result = "failed"
        setattr(out, result, getattr(out, result) + 1)
    return out
