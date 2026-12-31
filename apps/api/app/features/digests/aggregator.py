"""Builds digest metrics and sections from stored activity.

Activity comes from [window_start, window_end). Upcoming meetings and open backlogs (pending
reviews, overdue work, deals at risk) fall outside it by nature, so those sections carry
their own range. Sections with no records are left out.
"""

from __future__ import annotations

import asyncio
import logging
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone, tzinfo
from typing import Optional
from uuid import UUID

from app.features.admin_portal import service as svc
from app.features.admin_portal.kota import related_calls
from app.features.admin_portal.service import SKILLS, Act, Ctx, _plural, avg, ids, q
from app.features.analytics_hub import data as hub
from app.features.analytics_v2 import overview_kpis as kpi
from app.features.analytics_v2.metrics import as_utc
from app.features.analytics_v2.scope import AnalyticsScope
from app.features.call_review import service as review

from .schemas import ItemOut, SectionOut

logger = logging.getLogger(__name__)

MAX_ITEMS = 5
BACKLOG = timedelta(days=kpi.WINDOW_DAYS)
HISTORY = timedelta(days=120)  # same lookback as pre-call briefs
_TICK = timedelta(microseconds=1)  # the shared loaders include their upper bound
_EPOCH = datetime(2000, 1, 1, tzinfo=timezone.utc)
DEALS_HREF = "/app/deals"
QUEUE_HREF = "/app/review-queue"
QUEUE_KINDS = {"email": "Email draft", "crm_field": "CRM update", "forecast": "Forecast change"}


@dataclass
class Window:
    day: date
    cadence: str
    tz: tzinfo
    now: datetime
    start: datetime
    end: datetime

    def midnight(self, offset: int = 0) -> datetime:
        return midnight(self.day + timedelta(days=offset), self.tz)

    @property
    def meetings(self) -> tuple[datetime, datetime]:
        """Today's meetings in the morning, tomorrow's in the evening."""
        n = 0 if self.cadence == "morning" else 1
        return self.midnight(n), self.midnight(n + 1)


def midnight(day: date, tz: tzinfo) -> datetime:
    return as_utc(datetime.combine(day, time.min, tz))


def window_for(cadence: str, day: date, tz: tzinfo, now: datetime) -> Window:
    """Morning covers the whole prior day. Evening covers today up to now."""
    if cadence == "morning":
        return Window(
            day, cadence, tz, now, midnight(day - timedelta(days=1), tz), midnight(day, tz)
        )
    start = midnight(day, tz)
    end = max(start, min(now, midnight(day + timedelta(days=1), tz)))
    return Window(day, cadence, tz, now, start, end)


@dataclass
class Digest:
    metrics: dict[str, Optional[int]] = field(default_factory=dict)
    sections: list[SectionOut] = field(default_factory=list)
    new_drill: Optional[tuple[UUID, str]] = None  # (scenario id, title) to sync after commit

    def add(self, key, title, items: list[ItemOut], *, span=None, href=None, count=None):
        if not items:
            return
        self.sections.append(
            SectionOut(
                key=key,
                title=title,
                count=len(items) if count is None else count,
                items=items[:MAX_ITEMS],
                href=href,
                range_start=span[0] if span else None,
                range_end=span[1] if span else None,
            )
        )


def _clip(v, n: int = 200) -> Optional[str]:
    t = " ".join(v.split()) if isinstance(v, str) else ""
    return (t if len(t) <= n else t[: n - 1].rstrip() + "…") or None


def _join(*parts) -> Optional[str]:
    return " · ".join(p for p in parts if p) or None


def _delta(a: Optional[int], b: Optional[int]) -> Optional[int]:
    return None if a is None or b is None else a - b


def href_of(a: Act) -> str:
    if a.real and a.extra.get("source") == "captured":
        return f"/home/call-insights/{a.id}"
    return f"/training/{a.id}/results"


def _item(a: Act, title: str, detail: Optional[str] = None, score=...) -> ItemOut:
    return ItemOut(
        source_type="call" if a.real else "practice",
        source_id=str(a.id),
        occurred_at=a.at,
        title=_clip(title, 120) or "Call",
        detail=_clip(detail),
        href=href_of(a),
        score=a.overall if score is ... else score,
    )


def _title(a: Act) -> str:
    return a.title or ("Customer call" if a.real else "Practice session")


def activity(c: Ctx, reps: list[UUID], start: datetime, end: datetime, source="all") -> list[Act]:
    if end <= start:
        return []
    acts = svc.load_activity(c, reps, start, end - _TICK, source)
    # Failed captures and uploads still processing aren't completed calls.
    acts = [a for a in acts if not a.real or a.extra.get("analyzed")]
    if acts and has_revenue(c):
        # Same rule as the coaching pages: a unified evaluation replaces the original score.
        evals = {
            e["source_id"]: e
            for e in q(
                c.db,
                f"""SELECT source_id, evaluation_score, {', '.join(SKILLS)} FROM call_evaluations
                    WHERE org_id = :org AND status = 'completed'
                      AND source_id = ANY(CAST(:i AS uuid[]))""",
                org=c.org_id,
                i=ids(a.id for a in acts),
            )
        }
        for a in acts:
            if e := evals.get(a.id):
                a.overall = e["evaluation_score"]
                a.skills = {k: e[k] for k in SKILLS if e[k] is not None}
    return acts


# --- deals and review queue (revenue coaching migration) ---


def has_revenue(c: Ctx) -> bool:
    """Those sections appear once the revenue coaching migration has run."""
    return q(c.db, "SELECT to_regclass('review_queue_items') IS NOT NULL AS ok")[0]["ok"]


def _owned(c: Ctx, reps: list[UUID]) -> str:
    who = "TRUE" if c.sees_all else "d.owner_id = ANY(CAST(:r AS uuid[]))"
    return f"d.org_id = :org AND d.deleted_at IS NULL AND {who}"


def _deal_name(row: dict, names: Optional[dict] = None, hide=False) -> str:
    title = None if hide else row["deal"]
    owner = (names or {}).get(row["owner_id"])
    return _clip(_join(owner, title), 120) or "Deal"


def _deal_item(row, names=None, hide=False, detail=None, at=None, kind="deal", sid=None):
    return ItemOut(
        source_type=kind,
        source_id=str(sid or row["deal_id"]),
        occurred_at=as_utc(at) if at else None,
        title=_deal_name(row, names, hide),
        detail=_clip(detail),
        href=f"{DEALS_HREF}/{row['deal_id']}",
    )


def review_queue(c: Ctx, reps: list[UUID], now: datetime) -> list[dict]:
    return q(
        c.db,
        f"""SELECT r.id, r.deal_id, r.kind, r.title, r.proposed_payload AS p, r.evidence_json,
                   r.created_at, d.title AS deal, d.owner_id, d.forecast_category
            FROM review_queue_items r JOIN deals d ON d.id = r.deal_id
            WHERE r.org_id = :org AND r.status = 'pending' AND r.created_at < :now
              AND {_owned(c, reps)} ORDER BY r.created_at DESC LIMIT 200""",
        org=c.org_id,
        r=ids(reps),
        now=now,
    )


def queue_items(rows: list[dict]) -> list[ItemOut]:
    return [
        ItemOut(
            source_type="review",
            source_id=str(r["id"]),
            occurred_at=as_utc(r["created_at"]),
            title=_clip(r["title"], 120) or QUEUE_KINDS[r["kind"]],
            detail=_clip(_join(QUEUE_KINDS[r["kind"]], r["deal"])),
            href=QUEUE_HREF,
        )
        for r in rows
    ]


def committee_blockers(c: Ctx, reps: list[UUID]) -> list[ItemOut]:
    rows = q(
        c.db,
        f"""SELECT s.id, s.deal_id, s.name, s.title, s.created_at, d.title AS deal, d.owner_id
            FROM deal_stakeholders s JOIN deals d ON d.id = s.deal_id
            WHERE s.org_id = :org AND s.role = 'blocker' AND coalesce(d.status, 'open') = 'open'
              AND {_owned(c, reps)} ORDER BY s.sentiment NULLS LAST, s.created_at DESC LIMIT 100""",
        org=c.org_id,
        r=ids(reps),
    )
    return [
        _deal_item(r, detail=_join(r["name"], r["title"]), at=r["created_at"], sid=r["id"])
        for r in rows
    ]


def coached_deals(c: Ctx, reps: list[UUID], now: datetime) -> list[dict]:
    """Open deals whose forecast the deal coach disputes, minus any built on hidden calls."""
    rows = q(
        c.db,
        f"""SELECT d.id AS deal_id, d.title AS deal, d.owner_id, d.forecast_category,
                   d.coach_json AS coach, d.coach_at FROM deals d
            WHERE {_owned(c, reps)} AND coalesce(d.status, 'open') = 'open'
              AND d.coach_json->'forecast'->>'verdict' IN ('at_risk', 'unsupported')
            ORDER BY d.coach_at DESC NULLS LAST LIMIT 200""",
        org=c.org_id,
        r=ids(reps),
    )
    cited = {i for r in rows for i in r["coach"].get("call_ids") or []}
    seen = set()
    if cited:
        seen = {
            str(a.id) for a in svc.load_activity(c, reps, _EPOCH, now, "real", among=list(cited))
        }
    return [r for r in rows if set(r["coach"].get("call_ids") or []) <= seen]


def _cat(v) -> str:
    return str(v or "unset").replace("_", " ")


def forecast_items(queue, coached, names=None, hide=False) -> list[ItemOut]:
    """One entry per deal: a proposed forecast change, else the coach's unsupported verdict."""
    out = {}
    for r in queue:
        if r["kind"] != "forecast":
            continue
        ev = r["evidence_json"][0] if r["evidence_json"] else {}
        said = None if hide or not ev.get("quote") else f"“{ev['quote']}”"
        change = f"{_cat(r['forecast_category'])} → {_cat(r['p'].get('forecast_category'))}"
        out.setdefault(
            r["deal_id"],
            _deal_item(r, names, hide, _join(change.capitalize(), said), r["created_at"]),
        )
    for r in coached:
        if r["coach"]["forecast"].get("verdict") != "unsupported":
            continue
        why = None if hide else r["coach"]["forecast"].get("reasoning")
        label = f"Buyer evidence doesn't support {_cat(r['forecast_category'])}"
        out.setdefault(r["deal_id"], _deal_item(r, names, hide, _join(label, why), r["coach_at"]))
    return list(out.values())


def coached_risks(coached, names, hide) -> tuple[list[ItemOut], set[str]]:
    items, covered = [], set()
    for r in coached:
        risks = r["coach"].get("risks") or []
        why = (
            None
            if hide
            else (risks[0].get("point") if risks else r["coach"]["forecast"].get("reasoning"))
        )
        items.append(_deal_item(r, names, hide, _join("At risk", why), r["coach_at"]))
        covered |= set(r["coach"].get("call_ids") or [])
    return items, covered


def skill_misses(acts: list[Act], bar: int) -> list[tuple[str, int, Act]]:
    """(skill, average, weakest call) for each skill averaging below `bar`, worst first."""
    out = []
    for k in SKILLS:
        hits = [a for a in acts if k in a.skills]
        mean = avg(a.skills[k] for a in hits)
        if mean is not None and mean < bar:
            out.append((k, mean, min(hits, key=lambda a: a.skills[k])))
    return sorted(out, key=lambda m: m[1])


def top_objections(acts: list[Act]) -> list[tuple[str, int, str, Act]]:
    """(category, misses, example, example call), most missed first."""
    found: dict[str, list] = defaultdict(list)
    for a in acts:
        for text, won in a.objections:
            if won is False:
                found[hub.objection_category(text)].append((text, a))
    rows = [(k, len(v), *v[0]) for k, v in found.items()]
    return sorted(rows, key=lambda r: (-r[1], r[0]))


# --- shared loaders ---


@dataclass
class Drill:
    id: UUID
    rep_id: UUID
    title: str
    scenario_id: Optional[UUID]
    note: Optional[str]
    at: datetime
    due: Optional[datetime]
    done_at: Optional[datetime]
    open: bool
    minutes: Optional[int] = None


def load_drills(c: Ctx, reps: list[UUID], now: datetime) -> list[Drill]:
    if not reps:
        return []
    out = [
        Drill(
            r["id"],
            r["rep_id"],
            r["title"] or f"{SKILLS.get(r['skill_id'], 'Practice')} Drill",
            r["scenario_id"],
            r["note"],
            as_utc(r["created_at"]),
            as_utc(r["due_at"]) if r["due_at"] else None,
            as_utc(r["completed_at"]) if r["completed_at"] else None,
            r["status"] == "assigned",
            r["minutes"],
        )
        for r in q(
            c.db,
            """SELECT a.id, a.rep_id, a.skill_id, a.scenario_id, a.note, a.status, a.due_at,
                      a.completed_at, a.created_at, coalesce(b.name, ps.title) AS title,
                      (to_jsonb(a)->>'duration_minutes')::int AS minutes
               FROM drill_assignments a
               LEFT JOIN ai_roleplay_bots b ON b.id = a.bot_id
               LEFT JOIN playground_scenarios ps ON ps.id = a.scenario_id
               WHERE a.org_id = :org AND a.rep_id = ANY(CAST(:r AS uuid[]))
                 AND (a.status = 'assigned' OR a.completed_at >= :since)
               ORDER BY a.due_at NULLS LAST, a.created_at DESC LIMIT 2000""",
            org=c.org_id,
            r=ids(reps),
            since=now - timedelta(days=3),
        )
    ]
    members = [c.reps[r] for r in reps if r in c.reps]
    for a in hub.load_assignments(c.db, members, now - BACKLOG, now):
        out.append(
            Drill(
                a.id,
                a.rep_id,
                a.title,
                a.scenario_id,
                None,
                a.at,
                a.due,
                a.completed_at,
                not a.done,
            )
        )
    return sorted(out, key=lambda d: (d.due is None, d.due or d.at))


def _drill_item(d: Drill, w: Window) -> ItemOut:
    due = None
    if d.due:
        local = d.due.astimezone(w.tz)
        due = f"{'Overdue since' if d.due < w.now else 'Due'} {local:%b} {local.day}"
    return ItemOut(
        source_type="drill",
        source_id=str(d.id),
        occurred_at=d.done_at or d.at,
        title=d.title,
        detail=_clip(
            _join(
                f"{d.minutes} min" if d.minutes and "minute" not in (d.note or "") else None,
                d.note,
                None if d.done_at else due,
            )
        ),
        href=f"/training?scenario={d.scenario_id}" if d.scenario_id else "/training",
    )


# --- calendar ---


def personal_meetings(org_id: UUID, user_id: UUID, span) -> tuple[list[dict], bool]:
    """(meetings, failed) from the rep's own calendar. Call outside a DB session.

    The shared workspace calendar is left out here; stored_meetings() takes only the events
    this rep is on.
    """
    from app.call_capture.calendar import upcoming_events as cal

    async def go():
        found = cal._load_call_capture_google_meet(org_id, user_id) or (
            cal._load_workspace_google_calendar(org_id, user_id)
        )
        if not found:
            return []
        creds = await cal._refresh_credentials_if_needed(
            found[0], provider=found[1], organization_id=org_id, profile_id=user_id
        )
        return await cal.fetch_calendar_events(creds, time_min=span[0], time_max=span[1])

    try:
        live = asyncio.run(asyncio.wait_for(go(), 15))
    except Exception as e:
        logger.warning("digest calendar lookup failed for org=%s: %s", org_id, type(e).__name__)
        return [], True
    out = []
    for m in live:
        at = as_utc(datetime.fromisoformat(m["start_at"]))
        if span[0] <= at < span[1] and m.get("status") != "cancelled":
            out.append({"id": m["event_id"], "title": m["title"], "at": at})
    return out, False


def stored_meetings(c: Ctx, email: str, span, revenue=False) -> list[dict]:
    p = dict(org=c.org_id, u=c.user_id, s=span[0], e=span[1])
    rows = []
    if revenue:
        rows = q(
            c.db,
            """SELECT m.external_event_id AS id, m.title, m.start_time AS at,
                      d.id AS deal_id, d.title AS deal
               FROM external_meetings m LEFT JOIN deals d ON d.id = m.matched_deal_id
                 AND d.org_id = m.org_id AND d.owner_id = :u AND d.deleted_at IS NULL
               WHERE m.org_id = :org AND m.rep_id = :u
                 AND m.start_time >= :s AND m.start_time < :e""",
            **p,
        )
    rows += q(
        c.db,
        """SELECT external_meeting_id AS id, client_name AS title, started_at AS at
           FROM unified_sessions WHERE organization_id = :org AND sales_rep_id = :u
             AND state = 'LIVE' AND external_meeting_id IS NOT NULL
             AND started_at >= :s AND started_at < :e""",
        **p,
    )
    rows += hub.optional(
        c.db,
        lambda: q(
            c.db,
            """SELECT * FROM (
                 SELECT DISTINCT ON (external_id) external_id AS id, snippet AS title,
                        occurred_at AS at, payload, actor_email, subject_profile_id
                 FROM workspace_ingest_events
                 WHERE organization_id = :org AND event_type = 'calendar.event'
                   AND occurred_at >= :s AND occurred_at < :e
                 ORDER BY external_id, created_at DESC) x
               WHERE coalesce(payload->>'status', '') <> 'cancelled'
                 AND (subject_profile_id = :u OR (:m <> '' AND (lower(actor_email) = :m OR EXISTS (
                     SELECT 1 FROM jsonb_array_elements_text(admin_portal_arr(payload->'attendees')) g
                     WHERE lower(g) = :m))))""",
            m=(email or "").strip().lower(),
            **p,
        ),
    )
    return [
        {
            "id": r["id"],
            "title": (r["title"] or "").strip() or "Untitled meeting",
            "at": as_utc(r["at"]),
            "deal_id": r.get("deal_id"),
            "deal": r.get("deal"),
        }
        for r in rows
    ]


def meeting_items(meetings: list[dict], history: list[Act], w: Window) -> list[ItemOut]:
    unique = {}
    for m in meetings:
        unique.setdefault(m["id"], m)
    out = []
    for m in sorted(unique.values(), key=lambda m: m["at"]):
        past = next(iter(related_calls(m, history)), None)
        local = m["at"].astimezone(w.tz)
        clock = f"{local.hour % 12 or 12}:{local:%M %p}"
        missed = next((o for o, won in past.objections if won is False), None) if past else None
        context = None
        if past:
            context = (
                f"Last call scored {past.overall}" if past.overall is not None else "Prior call"
            )
            context = _join(context, f"Open objection: {missed}" if missed else None)
        out.append(
            ItemOut(
                source_type="meeting",
                source_id=m["id"],
                occurred_at=m["at"],
                title=_clip(m["title"], 120) or "Untitled meeting",
                detail=_clip(_join(clock, m.get("deal"), context)),
                href=(
                    f"{DEALS_HREF}/{m['deal_id']}"
                    if m.get("deal_id")
                    else href_of(past) if past else None
                ),
            )
        )
    return out


# --- rep ---


def _ensure_drill(c: Ctx, d: Digest, misses) -> None:
    """One 5-minute drill for the weakest skill. Unique indexes make reruns a no-op."""
    if not misses:
        return
    skill, _, call = misses[0]
    if q(
        c.db,
        """SELECT 1 FROM drill_assignments WHERE org_id = :org AND rep_id = :r
             AND skill_id = :k AND status = 'assigned' LIMIT 1""",
        org=c.org_id,
        r=c.user_id,
        k=skill,
    ):
        return
    made, scenario_id, title = svc.assign(
        c,
        [c.user_id],
        skill=skill,
        source="micro_drill",
        note=f"5 minute drill. {SKILLS[skill]} scored {call.skills[skill]} on a recent call",
        call_id=call.id,
    )
    if made:
        d.new_drill = (scenario_id, title)


def open_blockers(calls: list[Act]) -> list[ItemOut]:
    """Unresolved decision-maker objections, once per customer, from their latest call."""
    seen, out = set(), []
    for a in sorted(calls, key=lambda a: a.at, reverse=True):
        who = (a.title or str(a.id)).strip().lower()
        if who in seen:
            continue
        seen.add(who)
        if a.extra.get("outcome") in ("won", "lost"):
            continue
        hit = next(
            (
                o
                for o, won in a.objections
                if won is False and hub.objection_category(o) == "Decision maker"
            ),
            None,
        )
        if hit:
            out.append(_item(a, _title(a), hit))
    return out


def rep_digest(c: Ctx, w: Window, email: str, live: list[dict], calendar_failed=False) -> Digest:
    d, me = Digest(), [c.user_id]
    bar = c.prefs.defaults.pass_score
    backlog = (w.now - BACKLOG, w.now)
    acts = activity(c, me, w.start, w.end)
    calls = [a for a in acts if a.real]
    practice = [a for a in acts if not a.real]
    history = activity(c, me, w.now - HISTORY, w.now, "real")
    recent = [a for a in history if a.at >= backlog[0]]
    pending = [a for a in recent if a.extra.get("state") == "PENDING_REP_REVIEW"]
    revenue = has_revenue(c)
    stored = stored_meetings(c, email, w.meetings, revenue)
    meetings = meeting_items([*stored, *live], history, w)  # stored rows carry the deal
    call_avg = avg(a.overall for a in calls)
    d.metrics = {
        "real_calls": len(calls),
        "real_call_score": call_avg,
        "practice_sessions": len(practice),
        "meetings": len(meetings),
    }
    if calendar_failed:
        d.metrics["calendar_unavailable"] = 1
    queue = review_queue(c, me, w.now) if revenue else []
    if revenue:
        kinds = Counter(r["kind"] for r in queue)
        d.metrics.update({f"pending_{k}": kinds[k] for k in QUEUE_KINDS})
    # The evening digest gives forecast changes their own section.
    listed = [r for r in queue if w.cadence == "morning" or r["kind"] != "forecast"]
    review_items = queue_items(listed) + [
        _item(a, _title(a), "Call review waiting for you") for a in pending
    ]
    d.metrics["pending_reviews"] = len(queue) + len(pending)
    review_href = QUEUE_HREF if listed else "/home/call-insights"
    review_span = None if listed else backlog  # queue items have no age limit

    if w.cadence == "morning":
        misses = skill_misses(calls, bar)
        _ensure_drill(c, d, misses)
        drills = [x for x in load_drills(c, me, w.now) if x.open]
        committee = committee_blockers(c, me) if revenue else []
        blockers = committee + open_blockers(recent)
        d.metrics.update(skill_misses=len(misses), open_drills=len(drills), blockers=len(blockers))
        d.add("meetings", "Today's meetings", meetings, span=w.meetings)
        d.add(
            "blockers", "Buying committee blockers", blockers, span=None if committee else backlog
        )
        d.add(
            "calls",
            "Yesterday's calls",
            [
                _item(a, _title(a), (a.extra.get("outcome") or "").capitalize() or None)
                for a in calls
            ],
            href="/home/call-insights",
        )
        d.add(
            "skill_misses",
            "Skills to work on",
            [
                ItemOut(
                    source_type="call",
                    source_id=str(a.id),
                    occurred_at=a.at,
                    title=SKILLS[k],
                    detail=f"Below the {bar} target. Lowest on {_title(a)}",
                    href=href_of(a),
                    score=mean,
                )
                for k, mean, a in misses
            ],
        )
        d.add("drills", "Micro-drills", [_drill_item(x, w) for x in drills], href="/training")
        d.add("review", "Needs your review", review_items, span=review_span, href=review_href)
        return d

    drills = load_drills(c, me, w.now)
    done = [x for x in drills if x.done_at and w.start <= x.done_at < w.end]
    todo = [x for x in drills if x.open]
    practice_avg = avg(a.overall for a in practice)
    gap = _delta(call_avg, practice_avg)
    d.metrics.update(practice_score=practice_avg, score_delta=gap, drills_completed=len(done))
    if gap is not None:
        pair = [
            _item(calls[0], "Real calls average", _plural(len(calls), "call"), call_avg),
            _item(practice[0], "Practice average", _plural(len(practice), "session"), practice_avg),
        ]
        for it in pair:
            it.occurred_at = None  # an average has no single moment
        d.add("score_gap", "Practice vs. real calls", pair)
    d.add("completed", "Completed today", [_item(a, _title(a)) for a in acts])
    d.add("drills_done", "Drills finished", [_drill_item(x, w) for x in done])
    d.add("review", "Needs your review", review_items, span=review_span, href=review_href)
    if revenue:
        disputes = forecast_items(queue, coached_deals(c, me, w.now))
        d.metrics["forecast_disagreements"] = len(disputes)
        d.add("forecast", "Forecast vs. buyer evidence", disputes, href=DEALS_HREF)
    d.add(
        "rehearsal",
        "Tomorrow's rehearsal checklist",
        meetings + [_drill_item(x, w) for x in todo],
        span=w.meetings,
    )
    return d


# --- manager ---


def _moment_items(acts, names, prefs, kind=None) -> list[ItemOut]:
    by_id = {a.id: a for a in acts}
    found = svc.moments(acts, names, prefs, limit=50)
    if kind:
        found = [m for m in found if m.kind == kind]
    else:  # alternate so one kind can't fill the list
        halves = [[m for m in found if m.kind == k] for k in ("intervene", "reinforce")]
        found = [h[i] for i in range(50) for h in halves if i < len(h)]
    return [
        _item(
            by_id[m.activity_id],
            f"{m.rep_name}: {m.label}",
            _join(None if kind else m.kind.capitalize(), m.note or m.title),
        )
        for m in found
    ]


def _call_item(call: kpi.Call, detail: Optional[str], hide: bool, kind="call") -> ItemOut:
    return ItemOut(
        source_type=kind,
        source_id=str(call.session_id),
        occurred_at=call.at,
        title=_clip(_join(call.rep_name, None if hide else call.client_name), 120),
        detail=_clip(detail),
        href=f"/home/call-insights/{call.session_id}",
        score=review.score_of(call.analysis),
    )


def _rep_item(rep_id, name, detail, score=None, at=None) -> ItemOut:
    return ItemOut(
        source_type="rep",
        source_id=str(rep_id),
        occurred_at=at,
        title=name,
        detail=_clip(detail),
        href=f"/team/members/{rep_id}",
        score=score,
    )


def team_digest(c: Ctx, w: Window) -> Digest:
    d, reps, prefs = Digest(), list(c.reps), c.prefs.defaults
    names = {r: c.reps[r].name for r in reps}
    privacy = c.prefs.privacy_rules
    hide = privacy.hide_client_names
    since = w.now - (
        min(BACKLOG, timedelta(days=privacy.retention_days)) if privacy.retention_days else BACKLOG
    )
    backlog = (since, w.now)
    acts = activity(c, reps, w.start, w.end)
    scope = AnalyticsScope(c.org_id, c.user_id, c.role, "team", c.org_id, frozenset(reps))
    captured = review._load(c.db, scope, c.reps, since, w.now)[0] if reps else []
    flagged = [x for x in captured if review._needs_review(x)]

    if w.cadence == "evening":
        length = w.end - w.start
        prior = activity(c, reps, w.midnight(-1), w.midnight(-1) + length)
        rate = svc.pass_rate(acts, prefs.pass_score)
        objections = top_objections(acts)
        alerts = []
        if c.sees_all:  # workspace alerts span every team
            alerts = hub.optional(
                c.db,
                lambda: q(
                    c.db,
                    """SELECT id, title, summary, created_at FROM workspace_coaching_alerts
                       WHERE organization_id = :org AND status = 'pending'
                         AND (attention_type <> 'needs_training' OR severity = 'high')
                         AND created_at >= :s AND created_at < :e
                       ORDER BY created_at DESC LIMIT 50""",
                    org=c.org_id,
                    s=since,
                    e=w.now,
                ),
            )
        escalations = [_call_item(x, kpi.call_flag_reason(x), hide) for x in flagged] + [
            ItemOut(
                source_type="alert",
                source_id=str(a["id"]),
                occurred_at=as_utc(a["created_at"]),
                title=_clip(a["title"], 120) or "Coaching alert",
                detail=_clip(a["summary"]),
            )
            for a in alerts
        ]
        d.metrics = {
            "real_calls": sum(a.real for a in acts),
            "practice_sessions": sum(not a.real for a in acts),
            "volume_delta": len(acts) - len(prior),
            "pass_rate": rate,
            "pass_rate_delta": _delta(rate, svc.pass_rate(prior, prefs.pass_score)),
            "pass_score": prefs.pass_score,
            "objection_misses": sum(o[1] for o in objections),
            "escalations": len(escalations),
        }
        by_rep: dict[UUID, list[Act]] = defaultdict(list)
        for a in acts:
            by_rep[a.rep_id].append(a)
        d.add(
            "volume",
            "Call volume and pass rate",
            [
                _rep_item(
                    r,
                    names[r],
                    _join(
                        _plural(len(v), "call"),
                        (
                            None
                            if (p := svc.pass_rate(v, prefs.pass_score)) is None
                            else f"{p}% passed"
                        ),
                    ),
                    avg(a.overall for a in v),
                    v[0].at,
                )
                for r, v in sorted(by_rep.items(), key=lambda kv: -len(kv[1]))
            ],
            href="/admin/analytics",
        )
        d.add(
            "objections",
            "Top objection misses",
            [_item(a, f"{k} (missed {n}x)", f"“{text}”", None) for k, n, text, a in objections],
        )
        d.add(
            "intervene",
            "Where to intervene",
            _moment_items(acts, names, prefs, "intervene"),
            href="/admin/overview/coaching",
        )
        d.add(
            "reinforce",
            "What to reinforce",
            _moment_items(acts, names, prefs, "reinforce"),
            href="/admin/overview/coaching",
        )
        d.add(
            "escalations",
            "Unreviewed escalations",
            escalations,
            span=backlog,
            href="/admin/calls?filter=flagged",
        )
        return d

    courses, enrollments, done_keys = (
        kpi._load_courses(c.db, c.org_id, reps) if reps else ({}, [], set())
    )
    overdue = (
        Counter(kpi._load_overdue(c.db, c.org_id, reps, enrollments, done_keys, w.now, w.tz))
        if reps
        else Counter()
    )
    overdue.update(
        x.rep_id for x in load_drills(c, reps, w.now) if x.open and x.due and x.due < w.now
    )
    flags = Counter(x.user_id for x in flagged if w.start <= x.at < w.end)
    for f in hub.optional(
        c.db,
        lambda: q(
            c.db,
            """SELECT rep_id, count(*) AS n FROM rep_flags WHERE organization_id = :org
                 AND rep_id = ANY(CAST(:r AS uuid[])) AND NOT resolved GROUP BY rep_id""",
            org=c.org_id,
            r=ids(reps),
        ),
    ):
        flags[f["rep_id"]] += f["n"]

    month = midnight(w.day.replace(day=1), w.tz)
    attention, behind, uncertified = [], [], 0
    for r in reps:
        mine = [a for a in acts if a.rep_id == r]
        mean = avg(a.overall for a in mine)
        low = mean is not None and mean < prefs.concern_score
        if low or flags[r]:
            why = _join(
                f"Averaged {mean} across {_plural(len(mine), 'call')}" if low else None,
                _plural(flags[r], "open flag") if flags[r] else None,
            )
            attention.append(
                (
                    (not low, mean or 0, -flags[r]),
                    _rep_item(r, names[r], why, mean, mine[0].at if mine else None),
                )
            )
        status, _ = kpi._readiness(courses.get(r, []), month)
        pending = status in ("in_onboarding", "checks_pending")
        uncertified += pending
        if overdue[r] or pending:
            passed, total = kpi._ramp(courses.get(r, []))
            why = _join(
                f"{overdue[r]} overdue" if overdue[r] else None,
                (
                    (
                        f"Not certified, {passed} of {total} modules passed"
                        if total
                        else "Not certified"
                    )
                    if pending
                    else None
                ),
            )
            behind.append((-overdue[r], _rep_item(r, names[r], why)))

    revenue = has_revenue(c)
    coached = coached_deals(c, reps, w.now) if revenue else []
    deals, covered = coached_risks(coached, names, hide)
    disputes = forecast_items(review_queue(c, reps, w.now), coached, names, hide) if revenue else []
    for _, status, cs in review.group_deals(captured, w.now):
        if status == "on_track" or any(str(x.session_id) in covered for x in cs):
            continue
        last = cs[-1]
        read = None if hide else kpi._dict(last.analysis.get("admin_coaching")).get("deal_read")
        label = "At risk" if status == "at_risk" else "Going cold"
        deals.append(
            _call_item(last, _join(label, _clip(read) or kpi.call_flag_reason(last)), hide, "deal")
        )

    d.metrics = {
        "real_calls": sum(a.real for a in acts),
        "practice_sessions": sum(not a.real for a in acts),
        "reps_needing_attention": len(attention),
        "overdue": sum(overdue[r] for r in reps),
        "uncertified_reps": uncertified,
        "deals_at_risk": len(deals),
    }
    if revenue:
        d.metrics["forecast_disagreements"] = len(disputes)
    d.add(
        "attention",
        "Reps needing attention",
        [i for _, i in sorted(attention, key=lambda t: t[0])],
        href="/admin/teams",
    )
    d.add(
        "readiness",
        "Overdue and uncertified",
        [i for _, i in sorted(behind, key=lambda t: t[0])],
        href="/admin/overview/assignments",
    )
    d.add(
        "deals",
        "Deal risk alerts",
        deals,
        span=None if coached else backlog,
        href="/admin/calls/deal-risk",
    )
    d.add("forecast", "Forecast disagreements", disputes, href=DEALS_HREF)
    d.add(
        "moments",
        "Coaching moments",
        _moment_items(acts, names, prefs),
        href="/admin/overview/coaching",
    )
    return d
