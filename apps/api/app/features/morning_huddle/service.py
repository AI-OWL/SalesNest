"""Morning huddle: pick today's drills and aging units, assign them, track flagged calls."""

from __future__ import annotations

import logging
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone, tzinfo
from itertools import zip_longest
from typing import Optional
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.call_capture.analysis.coaching_analytics import dimension_scores_from_analysis
from app.core.config import settings
from app.core.database import get_db_session
from app.features.analytics_v2.metrics import as_utc
from app.features.analytics_v2.overview_kpis import (
    SKILL_WINDOW_DAYS,
    WINDOW_DAYS,
    Call,
    Period,
    Rep,
    analyzed_calls_query,
    call_flag_reason,
    call_overall,
    compute_skill_focus,
    is_analyzed,
    load_activity,
    load_reps,
    unreviewed_calls,
)
from app.features.analytics_v2.schemas import SkillScoreOut
from app.features.analytics_v2.scope import AnalyticsScope, load_org, resolve_scope
from app.features.analytics_v2.timezone_util import org_timezone_name
from app.features.auth.context import AuthContext
from app.features.playground.hub_classifier import ADMIN_ASSIGNED_TAG
from app.features.work_board.notifications import push_work_board_notification
from app.features.work_board.service import WorkBoardService
from app.models.company_dna import CompanyDna
from app.models.morning_huddle import (
    CallEvaluation,
    InventoryUnit,
    RoleplayAssignment,
    RooftopSettings,
)
from app.models.personas import Persona
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile

from .scenarios import (
    DRILL_MINUTES,
    DRILL_PREFIX,
    DRILLS,
    Dna,
    ScenarioSpec,
    call_spec,
    dna_from_row,
    drill_spec,
    drill_title,
    unit_label,
    walkaround_spec,
)
from .schemas import (
    AgingUnitOut,
    AssignmentOut,
    DigestSettingsUpdate,
    DrillOut,
    FlaggedCallListOut,
    FlaggedCallOut,
    FlaggedCallsOut,
    HuddleActionOut,
    HuddleRepOut,
    InventoryUnitIn,
    MorningHuddleOut,
    NextDigestOut,
)

logger = logging.getLogger(__name__)

DEFAULT_DIGEST_TIME = time(8, 0)
DEFAULT_TIMEZONE = "America/Chicago"
DUE_IN = timedelta(hours=24)
MAX_UNITS = 6
REVIEW_URL = "/call-capture?filter=flagged"


# --- pure helpers ---


def zone(name: Optional[str]) -> ZoneInfo:
    try:
        return ZoneInfo(name or DEFAULT_TIMEZONE)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo(DEFAULT_TIMEZONE)


def next_digest_at(now: datetime, at: time, tz: tzinfo) -> datetime:
    local = now.astimezone(tz)
    candidate = datetime.combine(local.date(), at, tz)
    if candidate <= local:
        candidate = datetime.combine(local.date() + timedelta(days=1), at, tz)
    return candidate


def digest_label(when: datetime, now: datetime) -> str:
    days = (when.date() - now.astimezone(when.tzinfo).date()).days
    clock = when.strftime("%I:%M %p").lstrip("0")
    return f"{'Today' if days == 0 else 'Tomorrow'}, {clock}"


def pick_drills(skills: list[SkillScoreOut]) -> list[tuple[str, Optional[SkillScoreOut]]]:
    """Weakest skill first, then the other scored skills; a general warmup fills the list."""
    picked: list[tuple[str, Optional[SkillScoreOut]]] = [
        (s.key, s) for s in skills if s.score is not None and s.key in DRILLS
    ]
    if not picked:
        picked.append(("general", None))
    seen = {k for k, _ in picked}
    return picked + [(k, None) for k in DRILLS if k not in seen and k != "general"]


def order_actions(drills: list[DrillOut], units: list[AgingUnitOut]) -> list[HuddleActionOut]:
    """Top drill, oldest unit, flagged calls; then alternate the remaining drills and units."""
    d = [HuddleActionOut(kind="drill", drill=x) for x in drills]
    u = [HuddleActionOut(kind="unit", unit=x) for x in units]
    rest = [a for pair in zip_longest(d[1:], u[1:]) for a in pair if a]
    spotlight = u[0] if u else HuddleActionOut(kind="inventory")
    return [*d[:1], spotlight, HuddleActionOut(kind="calls"), *rest]


def paginate(items: list, page: int, size: int) -> tuple[list, int]:
    last = max(1, -(-len(items) // size))
    page = min(max(1, page), last)
    return items[(page - 1) * size : page * size], page


def assigned_message(count: int) -> str:
    if count == 0:
        return "Already assigned today"
    return f"Assigned to {count} rep{'' if count == 1 else 's'}"


def _digest_out(row: RooftopSettings, now: datetime) -> NextDigestOut:
    enabled = bool(row.digest_enabled) and settings.MORNING_HUDDLE_SCHEDULER_ENABLED
    when = next_digest_at(now, row.huddle_digest_time, zone(row.timezone))
    return NextDigestOut(
        enabled=enabled,
        scheduled_at_iso=when.isoformat() if enabled else None,
        display_label=digest_label(when, now) if enabled else "Off",
        digest_time=row.huddle_digest_time.strftime("%H:%M"),
        timezone=row.timezone,
    )


# --- data access ---


def ensure_settings(db: Session, org_id: UUID, now: datetime) -> RooftopSettings:
    """Rooftops join the digest the first time a manager opens the huddle."""
    row = db.get(RooftopSettings, org_id)
    if row:
        return row
    tz_name = org_timezone_name(load_org(db, org_id), DEFAULT_TIMEZONE)
    local = now.astimezone(zone(tz_name))
    db.execute(
        insert(RooftopSettings)
        .values(
            rooftop_id=org_id,
            huddle_digest_time=DEFAULT_DIGEST_TIME,
            timezone=tz_name,
            digest_enabled=True,
            # Don't fire a late digest for a slot that passed before the rooftop joined.
            last_digest_on=local.date() if local.time() >= DEFAULT_DIGEST_TIME else None,
            updated_at=now,
        )
        .on_conflict_do_nothing()
    )
    return db.get(RooftopSettings, org_id)


def _dna(db: Session, org_id: UUID) -> Dna:
    return dna_from_row(db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first())


def _assigned_today(db: Session, org_id: UUID, today: date) -> dict[str, set[UUID]]:
    key = PlaygroundScenario.brief["huddle_key"].astext
    out: dict[str, set[UUID]] = defaultdict(set)
    for k, rep_id in (
        db.query(key, RoleplayAssignment.rep_id)
        .join(PlaygroundScenario, PlaygroundScenario.id == RoleplayAssignment.scenario_id)
        .filter(RoleplayAssignment.rooftop_id == org_id, RoleplayAssignment.assigned_on == today)
    ):
        out[k].add(rep_id)
    return out


def _flagged(
    db: Session,
    scope: AnalyticsScope,
    now: datetime,
    reps: dict[UUID, Rep],
    period: Optional[Period] = None,
):
    """Unreviewed flagged calls in the same window the Overview KPI uses."""
    since, until = (
        (period.start, period.end) if period else (now - timedelta(days=WINDOW_DAYS), None)
    )
    q = unreviewed_calls(analyzed_calls_query(db, scope, since, until))
    out = []
    for sid, uid, client, analysis, flagged, at, name in q:
        if not is_analyzed(analysis):
            continue
        rep = reps.get(uid)
        call = Call(
            sid, rep.name if rep else (name or "Rep"), client, as_utc(at), analysis, bool(flagged)
        )
        reason = call_flag_reason(call)
        if reason:
            out.append((call, uid, reason))
    return sorted(out, key=lambda r: r[0].at, reverse=True)


def build_huddle(
    db: Session,
    scope: AnalyticsScope,
    prefs: RooftopSettings,
    now: datetime,
    page=1,
    size=3,
    period: Optional[Period] = None,
) -> MorningHuddleOut:
    org_id = scope.org_id
    today = now.astimezone(zone(prefs.timezone)).date()
    reps = load_reps(db, scope)
    rep_ids = {r.user_id for r in reps}
    since = period.start if period else now - timedelta(days=SKILL_WINDOW_DAYS)
    *_, samples = load_activity(db, scope, reps, now, since, period)
    done = _assigned_today(db, org_id, today)
    dna = _dna(db, org_id)

    def assigned(key: str) -> bool:
        return bool(rep_ids) and rep_ids <= done.get(key, set())

    drills = [
        DrillOut(
            scenario_id=DRILL_PREFIX + key,
            title=drill_title(key, dna),
            duration_minutes=DRILL_MINUTES,
            eligible_rep_count=len(reps),
            lowest_skill_name=skill.label if skill else None,
            lowest_skill_score=skill.score if skill else None,
            already_assigned_today=assigned(DRILL_PREFIX + key),
            assigned_rep_ids=sorted(rep_ids & done.get(DRILL_PREFIX + key, set())),
            goal=DRILLS[key][2],
        )
        for key, skill in pick_drills(compute_skill_focus(now, samples, period).skills)
    ]
    units = [
        AgingUnitOut(
            unit_id=u.id,
            label=unit_label(u),
            days_on_lot=u.days_on_lot,
            spiff_bonus=float(u.spiff_bonus) if u.spiff_bonus else None,
            walkaround_scenario_id=u.walkaround_scenario_id,
            already_assigned_today=assigned(f"unit:{u.id}"),
            assigned_rep_ids=sorted(rep_ids & done.get(f"unit:{u.id}", set())),
        )
        for u in db.query(InventoryUnit)
        .filter(InventoryUnit.rooftop_id == org_id, InventoryUnit.status == "available")
        .order_by(InventoryUnit.days_on_lot.desc(), InventoryUnit.id)
        .limit(MAX_UNITS)
    ]
    flagged = _flagged(db, scope, now, {r.user_id: r for r in reps}, period)
    url = REVIEW_URL + (f"&team_id={scope.target_id}" if scope.scope_type == "team" else "")
    if period:
        url += "&" + period.query()
    actions = order_actions(drills, units)
    items, page = paginate(actions, page, size)
    return MorningHuddleOut(
        recommended_drill=drills[0],
        aging_unit_spotlight=units[0] if units else None,
        flagged_calls=FlaggedCallsOut(count=len(flagged), review_url=url),
        next_digest=_digest_out(prefs, now),
        actions=items,
        page=page,
        page_size=size,
        total=len(actions),
        reps=[
            HuddleRepOut(user_id=r.user_id, name=r.name)
            for r in sorted(reps, key=lambda r: r.name.lower())
        ],
    )


def _lock(db: Session, org_id: UUID) -> None:
    """Serialize assignments per rooftop so double clicks can't create twin scenarios."""
    db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:k))"), {"k": f"huddle:{org_id}"})


def _scenario_for(db: Session, org_id: UUID, spec: ScenarioSpec) -> PlaygroundScenario:
    """Reuse the cached scenario for this drill/unit/call, or create it."""
    found = (
        db.query(PlaygroundScenario)
        .filter(
            PlaygroundScenario.organization_id == org_id,
            PlaygroundScenario.is_active.is_(True),
            PlaygroundScenario.brief["huddle_key"].astext == spec.key,
        )
        .first()
    )
    if found:
        return found

    from app.features.playground.service import PlaygroundService, _coerce_custom_persona_payload

    hub = PlaygroundService()._hub_id_from_company_dna(org_id) or "automobile"
    p = _coerce_custom_persona_payload(
        {"disc_type": "D", "background": spec.description, "objection_patterns": spec.objections},
        spec.prompt,
        hub,
    )
    persona = Persona(
        name=p["name"],
        industry=p["industry"],
        disc_type=p["disc_type"],
        gender=p.get("gender"),
        tone=p.get("tone"),
        objection_patterns=p["objection_patterns"],
        background=p["background"],
        system_prompt=p["system_prompt"],
    )
    db.add(persona)
    db.flush()
    scenario = PlaygroundScenario(
        organization_id=org_id,
        persona_id=persona.id,
        title=spec.title[:255],
        description=spec.description,
        difficulty="medium",
        tags=[ADMIN_ASSIGNED_TAG, hub.replace("_", "-")],
        brief={
            "huddle_key": spec.key,
            "situation_brief": spec.description,
            "practice_prompt": spec.prompt[:8000],
        },
        sort_order=0,
        is_active=True,
    )
    db.add(scenario)
    db.flush()
    return scenario


def _assign(db, scope, scenario, rep_ids, source, now, today) -> int:
    if not rep_ids:
        return 0
    inserted = db.execute(
        insert(RoleplayAssignment)
        .values(
            [
                {
                    "id": uuid4(),
                    "rooftop_id": scope.org_id,
                    "scenario_id": scenario.id,
                    "rep_id": rid,
                    "assigned_by": scope.viewer_user_id,
                    "source_type": source,
                    "assigned_on": today,
                    "due_date": now + DUE_IN,
                    "status": "assigned",
                    "created_at": now,
                }
                for rid in rep_ids
            ]
        )
        .on_conflict_do_nothing(constraint="uq_roleplay_assignments_daily")
        .returning(RoleplayAssignment.rep_id)
    ).all()
    if inserted:
        # Rep inboxes hide Work Board notification types, so use one they show.
        for profile in db.query(Profile).filter(Profile.id.in_([rid for (rid,) in inserted])):
            push_work_board_notification(
                profile,
                notif_type="module_assigned",
                title="New practice roleplay assigned",
                body=scenario.title,
                action_url="/training/playground",
                action_label="Start practice",
            )
        # Reps reach the roleplay through the existing Training Hub assignment.
        db.execute(
            insert(PlaygroundScenarioAssignment)
            .values(
                [
                    {
                        "id": uuid4(),
                        "organization_id": scope.org_id,
                        "scenario_id": scenario.id,
                        "user_id": rid,
                        "assigned_by_user_id": scope.viewer_user_id,
                        "created_at": now,
                    }
                    for (rid,) in inserted
                ]
            )
            .on_conflict_do_nothing(index_elements=["scenario_id", "user_id"])
        )
    return len(inserted)


def _mark_reviewed(db, scope, call: Call, reason: str, now: datetime) -> None:
    values = {
        "overall_score": call_overall(call.analysis),
        "flagged": True,
        "flag_reason": reason[:255],
        "reviewed_by_manager": True,
        "reviewed_by": scope.viewer_user_id,
        "reviewed_at": now,
    }
    db.execute(
        insert(CallEvaluation)
        .values(
            id=uuid4(),
            session_id=call.session_id,
            rooftop_id=scope.org_id,
            created_at=call.at,
            **values,
        )
        .on_conflict_do_update(index_elements=["session_id"], set_=values)
    )


def _sync_work_board(scope: AnalyticsScope, scenario_id: UUID, title: str) -> None:
    try:
        with get_db_session() as db:
            pairs = [
                (uid, aid)
                for uid, aid in db.query(
                    PlaygroundScenarioAssignment.user_id, PlaygroundScenarioAssignment.id
                ).filter(PlaygroundScenarioAssignment.scenario_id == scenario_id)
            ]
        WorkBoardService().sync_scenario_assignment_items(
            organization_id=scope.org_id,
            scenario_id=scenario_id,
            scenario_title=title,
            assignments=pairs,
            assigned_by_id=scope.viewer_user_id,
        )
    except Exception:
        logger.exception("Work Board sync failed for huddle scenario=%s", scenario_id)


# --- use cases ---


def _scope(db: Session, auth: AuthContext, team_id: Optional[UUID]) -> AnalyticsScope:
    return resolve_scope(db, auth, scope_type="team" if team_id else "location", scope_id=team_id)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def get_huddle(
    auth: AuthContext, team_id: Optional[UUID], page: int, size: int, period=None
) -> MorningHuddleOut:
    now = _now()
    with get_db_session() as db:
        scope = _scope(db, auth, team_id)
        return build_huddle(
            db, scope, ensure_settings(db, scope.org_id, now), now, page, size, period
        )


def _run_assignment(auth, team_id, source, resolve) -> AssignmentOut:
    """`resolve(db, scope, reps, now)` returns (ScenarioSpec, rep_ids, after_hook | None)."""
    now = _now()
    with get_db_session() as db:
        scope = _scope(db, auth, team_id)
        _lock(db, scope.org_id)
        today = now.astimezone(zone(ensure_settings(db, scope.org_id, now).timezone)).date()
        reps = {r.user_id: r for r in load_reps(db, scope)}
        if not reps:
            raise ValueError("There are no reps on this team to assign.")
        spec, rep_ids, after = resolve(db, scope, reps, now)
        scenario = _scenario_for(db, scope.org_id, spec)
        if after:
            after(scenario)
        count = _assign(db, scope, scenario, rep_ids, source, now, today)
        scenario_id, title = scenario.id, scenario.title
    if count:
        _sync_work_board(scope, scenario_id, title)
    return AssignmentOut(
        assigned_count=count, scenario_id=scenario_id, message=assigned_message(count)
    )


def _targets(reps: dict, rep_ids: Optional[list[UUID]]) -> list[UUID]:
    targets = list(dict.fromkeys(rep_ids)) if rep_ids else list(reps)
    if any(r not in reps for r in targets):
        raise PermissionError("One or more reps are not on this team")
    return targets


def assign_drill(auth, team_id, scenario_id: str, rep_ids: Optional[list[UUID]]) -> AssignmentOut:
    key = scenario_id.removeprefix(DRILL_PREFIX)
    if not scenario_id.startswith(DRILL_PREFIX) or key not in DRILLS:
        raise LookupError("Drill not found")

    def resolve(db, scope, reps, now):
        return drill_spec(key, _dna(db, scope.org_id)), _targets(reps, rep_ids), None

    return _run_assignment(auth, team_id, "huddle_drill", resolve)


def spotlight_unit(
    auth, team_id, unit_id: UUID, rep_ids: Optional[list[UUID]] = None
) -> AssignmentOut:
    def resolve(db, scope, reps, now):
        unit = db.get(InventoryUnit, unit_id)
        if not unit or unit.rooftop_id != scope.org_id:
            raise LookupError("Vehicle not found")
        if unit.status != "available":
            raise ValueError("This vehicle is no longer available.")

        spec = walkaround_spec(unit, _dna(db, scope.org_id))

        def link(scenario):
            unit.walkaround_scenario_id = scenario.id
            # The scenario is cached per unit; keep it in step with the latest import.
            if scenario.description != spec.description:
                old = scenario.title.removesuffix(" Walkaround")
                new = unit_label(unit)
                persona = db.get(Persona, scenario.persona_id)
                if persona:
                    persona.background = spec.description
                    persona.system_prompt = persona.system_prompt.replace(
                        f"looking at a {old}.", f"looking at a {new}."
                    )
                scenario.title = spec.title[:255]
                scenario.description = spec.description
                scenario.brief = {
                    **(scenario.brief or {}),
                    "situation_brief": spec.description,
                    "practice_prompt": spec.prompt[:8000],
                }

        return spec, _targets(reps, rep_ids), link

    return _run_assignment(auth, team_id, "aging_unit", resolve)


def list_flagged_calls(auth, team_id, page: int, size: int, period=None) -> FlaggedCallListOut:
    with get_db_session() as db:
        scope = _scope(db, auth, team_id)
        reps = {r.user_id: r for r in load_reps(db, scope)}
        rows = _flagged(db, scope, _now(), reps, period)
        items, page = paginate(rows, page, size)
        return FlaggedCallListOut(
            items=[
                FlaggedCallOut(
                    session_id=c.session_id,
                    rep_name=c.rep_name,
                    client_name=c.client_name,
                    reason=reason,
                    overall_score=call_overall(c.analysis),
                    occurred_at=c.at,
                    can_assign=uid in reps,
                )
                for c, uid, reason in items
            ],
            page=page,
            page_size=size,
            total=len(rows),
        )


def _find_flagged(db, scope, reps, now, session_id, period=None):
    for call, uid, reason in _flagged(db, scope, now, reps, period):
        if call.session_id == session_id:
            return call, uid, reason
    raise LookupError("Flagged call not found")


def assign_call_roleplay(auth, session_id: UUID, period=None) -> AssignmentOut:
    def resolve(db, scope, reps, now):
        call, uid, reason = _find_flagged(db, scope, reps, now, session_id, period)
        if uid not in reps:
            raise ValueError("This call doesn't belong to an active rep.")
        spec = call_spec(
            session_id,
            call.analysis,
            dimension_scores_from_analysis(call.analysis),
            _dna(db, scope.org_id),
        )
        return spec, [uid], lambda _: _mark_reviewed(db, scope, call, reason, now)

    return _run_assignment(auth, None, "call_capture", resolve)


def review_call(auth, session_id: UUID, period=None) -> None:
    now = _now()
    with get_db_session() as db:
        scope = _scope(db, auth, None)
        reps = {r.user_id: r for r in load_reps(db, scope)}
        call, _, reason = _find_flagged(db, scope, reps, now, session_id, period)
        _mark_reviewed(db, scope, call, reason, now)


def import_inventory(auth, units: list[InventoryUnitIn]) -> int:
    now = _now()
    rows = {}
    for u in units:
        row = u.model_dump()
        row["vin"] = row["vin"].upper()
        row["trim"] = row["trim"] or None
        rows[row["vin"]] = {"id": uuid4(), "rooftop_id": auth.org_id, "updated_at": now, **row}
    stmt = insert(InventoryUnit).values(list(rows.values()))
    # Optional columns left out of the file keep their saved values.
    sent = set().union(*(u.model_fields_set for u in units))
    cols = [c for c in InventoryUnitIn.model_fields if c != "vin" and c in sent] + ["updated_at"]
    with get_db_session() as db:
        db.execute(
            stmt.on_conflict_do_update(
                constraint="uq_inventory_units_vin", set_={c: stmt.excluded[c] for c in cols}
            )
        )
    return len(rows)


def update_digest(auth, body: DigestSettingsUpdate) -> NextDigestOut:
    now = _now()
    with get_db_session() as db:
        row = ensure_settings(db, auth.org_id, now)
        at = body.digest_time.replace(second=0, microsecond=0, tzinfo=None)
        local = now.astimezone(zone(row.timezone))
        row.digest_enabled = body.enabled
        row.huddle_digest_time = at
        if local.time() >= at:
            row.last_digest_on = local.date()
        return _digest_out(row, now)
