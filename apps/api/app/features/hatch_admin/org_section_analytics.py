"""
Org-scoped aggregations for the admin analytics page sections that had no KPI API.

TODO(query-cost): These are on-request COUNT / GROUP BY queries — fine for typical org
size. If an org has tens of thousands of training_sessions or leads, add a daily
rollup job rather than widening these joins. Do not add VAD/latency here (process logs only).
"""

from __future__ import annotations

import logging
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import Date, and_, case, cast, func, text
from sqlalchemy.orm import Session

from app.database import get_db_session
from app.features.hatch_admin.analytics_range import resolve_analytics_window
from app.features.hatch_admin.monitoring_schemas import (
    CrmIntegrationsAnalyticsResponse,
    IntegrationConnectionRow,
    ModuleAttemptsToPassResponse,
    ModuleAttemptsToPassRow,
    ModuleTimeSpentResponse,
    ModuleTimeSpentRow,
    RagJobsSummaryResponse,
    SyncRunsDayPoint,
    VoiceAssignedScenarioRow,
    VoiceFocusTheme,
    VoiceLiveAnalyticsResponse,
    VoiceLiveDayPoint,
    VoiceLiveRepRow,
    VoiceScoreBand,
    VoiceSkillGap,
)
from app.models.crm_connections import CRMConnection
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession
from app.models.workspace import WorkspaceConnection, WorkspaceSyncRun

logger = logging.getLogger(__name__)

_CRM_CONNECTED = {"connected", "syncing"}
_WORKSPACE_CONNECTED = {"connected", "syncing", "active"}


def _crm_dna_counts(connection: CRMConnection) -> tuple[int, int]:
    mapping = connection.field_mapping if isinstance(connection.field_mapping, dict) else {}
    deals = int(mapping.get("last_sync_deals_count") or 0)
    objections = int(mapping.get("last_sync_objections_count") or 0)
    return deals, objections


_SYNC_FAIL = {"failed", "error", "partial"}
_SYNC_OK = {"success", "ok", "completed", "complete"}


def _score_expr():
    return func.coalesce(SessionReportCard.overall_score, SessionScore.overall_score)


_VOICE_DIMS = (
    ("tonality", "Tonality", SessionScore.tonality_score),
    ("pacing", "Pacing", SessionScore.pacing_score),
    ("objection_handling", "Objection handling", SessionScore.objection_handling_score),
)


def _as_float(value: Any) -> Optional[float]:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _norm_key(label: str) -> str:
    """Normalize a skill label to a merge key so the same skill from two
    different sources (fixed SessionScore dims vs. report-card skill_radar
    JSON) lands in one bucket instead of two — e.g. a report card using the
    key "objections" with label "Objection handling" must merge with the
    fixed "objection_handling" dimension rather than creating a lookalike
    second entry with a different average (seen in QA as two "Objection
    handling" bars with different scores)."""
    return re.sub(r"[^a-z0-9]+", "_", label.strip().lower()).strip("_")


def _weakest_pair(parts: list[tuple[str, float]]) -> tuple[Optional[str], Optional[float]]:
    if not parts:
        return None, None
    label, score = min(parts, key=lambda p: p[1])
    return label, round(score, 1)


def _radar_points(raw: Any) -> list[tuple[str, str, float]]:
    if not isinstance(raw, dict):
        return []
    out: list[tuple[str, str, float]] = []
    for item in raw.get("skill_radar") or []:
        if not isinstance(item, dict):
            continue
        label = str(item.get("label") or item.get("key") or "").strip()
        if not label:
            continue
        score = _as_float(item.get("score"))
        if score is None:
            continue
        # Merge key is derived from the label itself, not the JSON's own key
        # field — different sources use different key spellings for the same
        # skill, but the label is what actually gets displayed and compared.
        out.append((_norm_key(label), label, score))
    return out


def _focus_lines(raw: Any) -> list[str]:
    if not isinstance(raw, dict):
        return []
    lines: list[str] = []
    for item in raw.get("focus_areas") or []:
        text_line = str(item).strip()
        if text_line:
            lines.append(text_line[:160])
    return lines


def _skill_gaps_from_acc(skill_acc: dict[str, dict[str, Any]]) -> list[VoiceSkillGap]:
    gaps = [
        VoiceSkillGap(
            label=str(v["label"]),
            avg_score=round(float(v["sum"]) / float(v["n"]), 1) if v["n"] else None,
            sample_count=int(v["n"]),
        )
        for v in skill_acc.values()
        if v["n"]
    ]
    gaps.sort(key=lambda g: (g.avg_score is None, g.avg_score if g.avg_score is not None else 0))
    return gaps


def _score_bands_from_counts(needs: int, solid: int, strong: int) -> list[VoiceScoreBand]:
    return [
        VoiceScoreBand(label="Needs coaching", count=int(needs or 0)),
        VoiceScoreBand(label="Solid", count=int(solid or 0)),
        VoiceScoreBand(label="Strong", count=int(strong or 0)),
    ]


def _focus_themes_from_counter(counter: Counter[str], limit: int = 8) -> list[VoiceFocusTheme]:
    return [VoiceFocusTheme(label=label, count=n) for label, n in counter.most_common(limit)]


def _voice_base(db: Session, organization_id: UUID, start_dt: datetime, end_dt: datetime):
    # TODO(query-cost): join training_sessions → profiles (org filter) + optional scores.
    # Index today is (user_id, started_at). Org filter is via profiles.organization_id.
    return (
        db.query(TrainingSession)
        .join(Profile, Profile.id == TrainingSession.user_id)
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(Profile.organization_id == organization_id)
        .filter(TrainingSession.created_at >= start_dt)
        .filter(TrainingSession.created_at <= end_dt)
    )


def _assigned_scenario_status(session_count: int, completed_sessions: int) -> str:
    if session_count <= 0:
        return "not_started"
    if completed_sessions > 0:
        return "completed"
    return "in_progress"


def _build_assigned_scenario_rows(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
) -> list[VoiceAssignedScenarioRow]:
    """Rep × assigned scenario performance within the analytics window."""
    assignment_rows = (
        db.query(PlaygroundScenarioAssignment, PlaygroundScenario, Profile)
        .join(PlaygroundScenario, PlaygroundScenario.id == PlaygroundScenarioAssignment.scenario_id)
        .join(Profile, Profile.id == PlaygroundScenarioAssignment.user_id)
        .filter(PlaygroundScenarioAssignment.organization_id == organization_id)
        .filter(PlaygroundScenario.organization_id == organization_id)
        .filter(PlaygroundScenario.is_active.is_(True))
        .all()
    )
    if not assignment_rows:
        return []

    scenario_ids = sorted({str(a.scenario_id) for a, _, _ in assignment_rows})
    score = _score_expr()
    scenario_id_col = TrainingSession.session_metadata["scenario_id"].astext

    stats_rows = (
        db.query(
            TrainingSession.user_id,
            scenario_id_col.label("scenario_id"),
            func.count(TrainingSession.id),
            func.sum(case((TrainingSession.status == "completed", 1), else_=0)),
            func.sum(case((TrainingSession.status == "abandoned", 1), else_=0)),
            func.max(
                case(
                    (and_(TrainingSession.status == "completed", score.isnot(None)), score),
                    else_=None,
                )
            ),
            func.avg(case((score.isnot(None), score), else_=None)),
            func.max(TrainingSession.created_at),
        )
        .join(Profile, Profile.id == TrainingSession.user_id)
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(Profile.organization_id == organization_id)
        .filter(TrainingSession.created_at >= start_dt)
        .filter(TrainingSession.created_at <= end_dt)
        .filter(scenario_id_col.in_(scenario_ids))
        .group_by(TrainingSession.user_id, scenario_id_col)
        .all()
    )

    stats: dict[tuple[str, str], dict[str, Any]] = {}
    for row in stats_rows:
        uid = str(row[0])
        sid = str(row[1] or "").strip()
        if not sid:
            continue
        stats[(uid, sid)] = {
            "session_count": int(row[2] or 0),
            "completed_sessions": int(row[3] or 0),
            "abandoned_sessions": int(row[4] or 0),
            "best_score": round(float(row[5]), 1) if row[5] is not None else None,
            "avg_score": round(float(row[6]), 1) if row[6] is not None else None,
            "last_practiced_at": row[7],
        }

    out: list[VoiceAssignedScenarioRow] = []
    for assignment, scenario, profile in assignment_rows:
        uid = str(assignment.user_id)
        sid = str(scenario.id)
        hit = stats.get((uid, sid), {})
        session_count = int(hit.get("session_count") or 0)
        completed_sessions = int(hit.get("completed_sessions") or 0)
        out.append(
            VoiceAssignedScenarioRow(
                scenario_id=sid,
                scenario_title=str(scenario.title or "Scenario"),
                user_id=uid,
                full_name=profile.full_name if profile else None,
                session_count=session_count,
                completed_sessions=completed_sessions,
                abandoned_sessions=int(hit.get("abandoned_sessions") or 0),
                best_score=hit.get("best_score"),
                avg_score=hit.get("avg_score"),
                last_practiced_at=hit.get("last_practiced_at"),
                status=_assigned_scenario_status(session_count, completed_sessions),
            )
        )

    status_rank = {"not_started": 2, "in_progress": 1, "completed": 0}
    out.sort(
        key=lambda r: (
            status_rank.get(r.status, 9),
            r.best_score if r.best_score is not None else 999,
            (r.full_name or "").lower(),
            r.scenario_title.lower(),
        )
    )
    return out


def get_voice_live_analytics(
    organization_id: UUID,
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> VoiceLiveAnalyticsResponse:
    window = resolve_analytics_window(range_days, start_date, end_date)
    with get_db_session() as db:
        practice_sessions = int(
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .with_entities(func.count(TrainingSession.id))
            .scalar()
            or 0
        )
        avg_session_score = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .with_entities(func.avg(_score_expr()))
            .scalar()
        )
        avg_f = round(float(avg_session_score), 1) if avg_session_score is not None else None

        score = _score_expr()

        # TODO(query-cost): extra COUNT/AVG filters on the same window join.
        completed_sessions = int(
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .filter(TrainingSession.status == "completed")
            .with_entities(func.count(TrainingSession.id))
            .scalar()
            or 0
        )
        abandoned_sessions = int(
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .filter(TrainingSession.status == "abandoned")
            .with_entities(func.count(TrainingSession.id))
            .scalar()
            or 0
        )
        type_rows = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .with_entities(TrainingSession.session_type, func.count(TrainingSession.id))
            .group_by(TrainingSession.session_type)
            .all()
        )
        type_map = {str(row[0] or "voice"): int(row[1] or 0) for row in type_rows}
        voice_sessions = type_map.get("voice", 0)
        text_sessions = type_map.get("text", 0)

        scored_sessions = int(
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .filter(score.isnot(None))
            .with_entities(func.count(TrainingSession.id))
            .scalar()
            or 0
        )
        avg_duration = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .filter(TrainingSession.duration_seconds.isnot(None))
            .filter(TrainingSession.duration_seconds > 0)
            .with_entities(func.avg(TrainingSession.duration_seconds))
            .scalar()
        )
        avg_duration_seconds = int(round(float(avg_duration))) if avg_duration is not None else None

        band_row = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .filter(score.isnot(None))
            .with_entities(
                func.sum(case((score < 60, 1), else_=0)),
                func.sum(case((and_(score >= 60, score < 80), 1), else_=0)),
                func.sum(case((score >= 80, 1), else_=0)),
            )
            .first()
        )
        score_bands = [
            VoiceScoreBand(
                label="Needs coaching", count=int((band_row[0] if band_row else 0) or 0)
            ),
            VoiceScoreBand(label="Solid", count=int((band_row[1] if band_row else 0) or 0)),
            VoiceScoreBand(label="Strong", count=int((band_row[2] if band_row else 0) or 0)),
        ]

        dim_row = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .with_entities(
                func.avg(SessionScore.tonality_score),
                func.avg(SessionScore.pacing_score),
                func.avg(SessionScore.objection_handling_score),
                func.count(SessionScore.tonality_score),
                func.count(SessionScore.pacing_score),
                func.count(SessionScore.objection_handling_score),
            )
            .first()
        )
        # Keyed by normalized label so a report-card radar entry for the same
        # skill (possibly under a different raw key) merges into this bucket
        # instead of creating a duplicate with a different average.
        skill_acc: dict[str, dict[str, Any]] = {}
        if dim_row:
            for i, (_key, label, _col) in enumerate(_VOICE_DIMS):
                avg_v = _as_float(dim_row[i])
                n = int(dim_row[i + 3] or 0)
                if avg_v is None or n <= 0:
                    continue
                skill_acc[_norm_key(label)] = {"label": label, "sum": avg_v * n, "n": n}

        # TODO(query-cost): JSONB skill_radar / focus_areas for report cards in window.
        card_rows = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .filter(SessionReportCard.id.isnot(None))
            .with_entities(TrainingSession.user_id, SessionReportCard.growth_insights_json)
            .all()
        )
        radar_by_user: dict[Any, dict[str, dict[str, Any]]] = defaultdict(dict)
        focus_counter: Counter[str] = Counter()
        focus_by_user: dict[Any, Counter[str]] = defaultdict(Counter)
        for uid, raw in card_rows:
            for key, label, sc in _radar_points(raw):
                bucket = skill_acc.setdefault(key, {"label": label, "sum": 0.0, "n": 0})
                bucket["sum"] += sc
                bucket["n"] += 1
                ub = radar_by_user[uid].setdefault(key, {"label": label, "sum": 0.0, "n": 0})
                ub["sum"] += sc
                ub["n"] += 1
            for line in _focus_lines(raw):
                focus_counter[line] += 1
                focus_by_user[uid][line] += 1

        skill_gaps = _skill_gaps_from_acc(skill_acc)
        weakest_skill = skill_gaps[0].label if skill_gaps else None
        weakest_skill_score = skill_gaps[0].avg_score if skill_gaps else None
        focus_themes = _focus_themes_from_counter(focus_counter)

        day_col = cast(TrainingSession.created_at, Date)
        day_rows = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .with_entities(day_col.label("day"), func.count(TrainingSession.id), func.avg(score))
            .group_by(day_col)
            .order_by(day_col)
            .all()
        )
        volume = [
            VoiceLiveDayPoint(
                date=str(row[0]),
                sessions=int(row[1] or 0),
                avg_score=round(float(row[2]), 1) if row[2] is not None else None,
            )
            for row in day_rows
        ]

        user_day_rows = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .with_entities(
                TrainingSession.user_id,
                day_col.label("day"),
                func.count(TrainingSession.id),
                func.avg(score),
            )
            .group_by(TrainingSession.user_id, day_col)
            .order_by(day_col)
            .all()
        )
        volume_by_user: dict[Any, list[VoiceLiveDayPoint]] = defaultdict(list)
        for uid, day, cnt, avg in user_day_rows:
            volume_by_user[uid].append(
                VoiceLiveDayPoint(
                    date=str(day),
                    sessions=int(cnt or 0),
                    avg_score=round(float(avg), 1) if avg is not None else None,
                )
            )

        user_band_rows = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .filter(score.isnot(None))
            .with_entities(
                TrainingSession.user_id,
                func.sum(case((score < 60, 1), else_=0)),
                func.sum(case((and_(score >= 60, score < 80), 1), else_=0)),
                func.sum(case((score >= 80, 1), else_=0)),
            )
            .group_by(TrainingSession.user_id)
            .all()
        )
        bands_by_user = {
            row[0]: (int(row[1] or 0), int(row[2] or 0), int(row[3] or 0)) for row in user_band_rows
        }

        type_by_user: dict[Any, dict[str, int]] = defaultdict(lambda: {"voice": 0, "text": 0})
        type_user_rows = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .with_entities(
                TrainingSession.user_id,
                TrainingSession.session_type,
                func.count(TrainingSession.id),
            )
            .group_by(TrainingSession.user_id, TrainingSession.session_type)
            .all()
        )
        for uid, session_type, cnt in type_user_rows:
            type_by_user[uid][str(session_type or "voice")] = int(cnt or 0)

        rep_rows = (
            _voice_base(db, organization_id, window.start_dt, window.end_dt)
            .with_entities(
                Profile.id,
                Profile.full_name,
                func.count(TrainingSession.id),
                func.avg(score),
                func.avg(SessionScore.tonality_score),
                func.avg(SessionScore.pacing_score),
                func.avg(SessionScore.objection_handling_score),
                func.count(SessionScore.tonality_score),
                func.count(SessionScore.pacing_score),
                func.count(SessionScore.objection_handling_score),
                func.sum(case((TrainingSession.status == "completed", 1), else_=0)),
                func.sum(case((TrainingSession.status == "abandoned", 1), else_=0)),
                func.sum(case((score.isnot(None), 1), else_=0)),
            )
            .group_by(Profile.id, Profile.full_name)
            .all()
        )
        per_rep: list[VoiceLiveRepRow] = []
        for row in rep_rows:
            uid = row[0]
            rep_skill_acc: dict[str, dict[str, Any]] = {}
            for i, (_key, label, _col) in enumerate(_VOICE_DIMS):
                avg_v = _as_float(row[4 + i])
                n = int(row[7 + i] or 0)
                if avg_v is not None and n > 0:
                    rep_skill_acc[_norm_key(label)] = {"label": label, "sum": avg_v * n, "n": n}
            for key, bucket in radar_by_user.get(uid, {}).items():
                existing = rep_skill_acc.setdefault(
                    key, {"label": str(bucket["label"]), "sum": 0.0, "n": 0}
                )
                existing["sum"] += float(bucket["sum"])
                existing["n"] += int(bucket["n"])
            dim_parts = [
                (str(v["label"]), round(float(v["sum"]) / float(v["n"]), 1))
                for v in rep_skill_acc.values()
                if v["n"]
            ]
            weak_label, weak_score = _weakest_pair(dim_parts)
            avg_rep = round(float(row[3]), 1) if row[3] is not None else None
            band_counts = bands_by_user.get(uid, (0, 0, 0))
            session_types = type_by_user.get(uid, {"voice": 0, "text": 0})
            per_rep.append(
                VoiceLiveRepRow(
                    user_id=str(uid),
                    full_name=row[1],
                    session_count=int(row[2] or 0),
                    completed_sessions=int(row[10] or 0),
                    abandoned_sessions=int(row[11] or 0),
                    scored_sessions=int(row[12] or 0),
                    voice_sessions=int(session_types.get("voice", 0)),
                    text_sessions=int(session_types.get("text", 0)),
                    avg_score=avg_rep,
                    weakest_skill=weak_label,
                    weakest_score=weak_score,
                    score_bands=_score_bands_from_counts(*band_counts),
                    skill_gaps=_skill_gaps_from_acc(rep_skill_acc),
                    focus_themes=_focus_themes_from_counter(focus_by_user.get(uid, Counter())),
                    volume_over_time=volume_by_user.get(uid, []),
                )
            )
        needs_coaching_reps = sum(
            1 for r in per_rep if r.avg_score is not None and r.avg_score < 60
        )
        per_rep.sort(
            key=lambda r: (
                0 if (r.avg_score is not None and r.avg_score < 60) else 1,
                r.avg_score if r.avg_score is not None else 999,
                r.weakest_score if r.weakest_score is not None else 999,
                -r.session_count,
            )
        )

        assigned_scenarios = _build_assigned_scenario_rows(
            db, organization_id, window.start_dt, window.end_dt
        )

        return VoiceLiveAnalyticsResponse(
            practice_sessions=practice_sessions,
            completed_sessions=completed_sessions,
            abandoned_sessions=abandoned_sessions,
            voice_sessions=voice_sessions,
            text_sessions=text_sessions,
            scored_sessions=scored_sessions,
            avg_session_score=avg_f,
            avg_duration_seconds=avg_duration_seconds,
            needs_coaching_reps=needs_coaching_reps,
            weakest_skill=weakest_skill,
            weakest_skill_score=weakest_skill_score,
            score_bands=score_bands,
            skill_gaps=skill_gaps,
            focus_themes=focus_themes,
            volume_over_time=volume,
            per_rep=per_rep,
            assigned_scenarios=assigned_scenarios,
            range_days=window.days,
        )


def get_crm_integrations_analytics(
    organization_id: UUID,
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> CrmIntegrationsAnalyticsResponse:
    # TODO(query-cost): cheap COUNT/GROUP BY on crm_connections, workspace_sync_runs.
    window = resolve_analytics_window(range_days, start_date, end_date)
    with get_db_session() as db:
        crm_rows = (
            db.query(CRMConnection).filter(CRMConnection.organization_id == organization_id).all()
        )
        connected_crms = sum(1 for c in crm_rows if (c.status or "").lower() in _CRM_CONNECTED)
        crm_sync_errors = sum(
            1 for c in crm_rows if (c.last_sync_status or "").lower() in _SYNC_FAIL
        )

        deals_in_dna = 0
        objections_in_dna = 0
        for c in crm_rows:
            deals, objections = _crm_dna_counts(c)
            deals_in_dna += deals
            objections_in_dna += objections

        ws_runs = (
            db.query(WorkspaceSyncRun)
            .filter(WorkspaceSyncRun.organization_id == organization_id)
            .filter(WorkspaceSyncRun.started_at >= window.start_dt)
            .filter(WorkspaceSyncRun.started_at <= window.end_dt)
            .all()
        )
        ws_fail = sum(1 for r in ws_runs if (r.status or "").lower() in _SYNC_FAIL)
        ws_ok = sum(1 for r in ws_runs if (r.status or "").lower() in _SYNC_OK)
        ws_total = len(ws_runs)
        workspace_events_ingested = sum(int(r.events_ingested or 0) for r in ws_runs)

        sync_errors = crm_sync_errors + ws_fail
        if ws_total > 0:
            sync_success_rate = round(100.0 * ws_ok / ws_total, 1)
        else:
            judged = [c for c in crm_rows if c.last_sync_status]
            ok = sum(1 for c in judged if (c.last_sync_status or "").lower() in _SYNC_OK)
            sync_success_rate = round(100.0 * ok / len(judged), 1) if judged else None

        run_day_col = cast(WorkspaceSyncRun.started_at, Date)
        sync_runs_per_day = [
            SyncRunsDayPoint(
                date=str(row[0]),
                runs=int(row[1] or 0),
                failures=int(row[2] or 0),
                events_ingested=int(row[3] or 0),
            )
            for row in (
                db.query(
                    run_day_col,
                    func.count(WorkspaceSyncRun.id),
                    func.sum(
                        case(
                            (WorkspaceSyncRun.status.in_(list(_SYNC_FAIL)), 1),
                            else_=0,
                        )
                    ),
                    func.coalesce(func.sum(WorkspaceSyncRun.events_ingested), 0),
                )
                .filter(WorkspaceSyncRun.organization_id == organization_id)
                .filter(WorkspaceSyncRun.started_at >= window.start_dt)
                .filter(WorkspaceSyncRun.started_at <= window.end_dt)
                .group_by(run_day_col)
                .order_by(run_day_col)
                .all()
            )
        ]

        connections: list[IntegrationConnectionRow] = []
        for c in crm_rows:
            deals, objections = _crm_dna_counts(c)
            connections.append(
                IntegrationConnectionRow(
                    kind="crm",
                    provider=c.provider,
                    status=c.status or "disconnected",
                    last_sync_at=c.last_sync_at,
                    last_sync_status=c.last_sync_status,
                    last_sync_error=c.last_sync_error,
                    last_sync_deals_count=deals,
                    last_sync_objections_count=objections,
                )
            )
        ws_conns = (
            db.query(WorkspaceConnection)
            .filter(WorkspaceConnection.organization_id == organization_id)
            .all()
        )
        connected_workspaces = sum(
            1 for c in ws_conns if (c.status or "").lower() in _WORKSPACE_CONNECTED
        )
        for c in ws_conns:
            connections.append(
                IntegrationConnectionRow(
                    kind="workspace",
                    provider=c.provider,
                    status=c.status or "disconnected",
                    last_sync_at=c.last_sync_at,
                    last_sync_status=c.last_sync_status,
                    last_sync_error=c.last_sync_error,
                    last_sync_deals_count=None,
                    last_sync_objections_count=None,
                )
            )

        return CrmIntegrationsAnalyticsResponse(
            connected_crms=connected_crms,
            connected_workspaces=connected_workspaces,
            deals_in_dna=deals_in_dna,
            objections_in_dna=objections_in_dna,
            sync_errors=sync_errors,
            sync_success_rate=sync_success_rate,
            workspace_sync_runs=ws_total,
            workspace_events_ingested=workspace_events_ingested,
            sync_runs_per_day=sync_runs_per_day,
            connections=connections,
            range_days=window.days,
        )


def get_rag_jobs_this_month(organization_id: UUID) -> RagJobsSummaryResponse:
    # TODO(query-cost): COUNT onboarding_rag_jobs by organization_id + created_at.
    # Rows may be session-only (null org) until claimed — those are excluded.
    month_start = datetime.now(timezone.utc).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )
    with get_db_session() as db:
        try:
            n = db.execute(
                text(
                    """
                    SELECT COUNT(*) FROM onboarding_rag_jobs
                    WHERE organization_id = :org_id
                      AND created_at >= :month_start
                    """
                ),
                {"org_id": str(organization_id), "month_start": month_start},
            ).scalar()
            return RagJobsSummaryResponse(rag_jobs_this_month=int(n or 0))
        except Exception:
            logger.exception("RAG jobs count failed for org %s", organization_id)
            return RagJobsSummaryResponse(rag_jobs_this_month=0)


def _attempts_until_first_pass(attempts: list[tuple[datetime, Optional[bool]]]) -> Optional[int]:
    """Count attempts (1-based) through the first passed=True row. None if never passed."""
    ordered = sorted(
        attempts,
        key=lambda x: x[0] or datetime(1970, 1, 1, tzinfo=timezone.utc),
    )
    for i, (_, passed) in enumerate(ordered, start=1):
        if passed is True:
            return i
    return None


def get_module_time_spent(
    organization_id: UUID,
    course_id: Optional[UUID] = None,
) -> ModuleTimeSpentResponse:
    """
    TODO(query-cost): AVG(hatch_module_progress.time_spent_seconds) grouped by module,
    org-filtered via hatch_enrollments. Skip zero-time rows so empty assignments
    don't pull the mean down. Fine at typical org size.
    """
    with get_db_session() as db:
        from app.models.hatch_enrollments import HatchEnrollment
        from app.models.hatch_module_progress import HatchModuleProgress
        from app.models.hatch_modules import HatchModule

        q = (
            db.query(
                HatchModule.id,
                HatchModule.title,
                HatchModule.order_index,
                HatchModule.course_id,
                func.avg(HatchModuleProgress.time_spent_seconds),
            )
            .join(HatchModuleProgress, HatchModuleProgress.module_id == HatchModule.id)
            .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
            .filter(HatchEnrollment.organization_id == organization_id)
            .filter(HatchModuleProgress.time_spent_seconds > 0)
        )
        if course_id is not None:
            q = q.filter(HatchEnrollment.course_id == course_id)
        rows = q.group_by(
            HatchModule.id, HatchModule.title, HatchModule.order_index, HatchModule.course_id
        ).all()
        avgs = [float(avg or 0) for *_, avg in rows if avg is not None]
        org_avg = (sum(avgs) / len(avgs)) if avgs else None
        out: list[ModuleTimeSpentRow] = []
        for mid, title, order_idx, cid, avg in rows:
            seconds = float(avg or 0)
            out.append(
                ModuleTimeSpentRow(
                    module_id=str(mid),
                    module_title=title or "Module",
                    order_index=int(order_idx or 0),
                    course_id=str(cid) if cid else None,
                    avg_seconds=seconds,
                    longer_than_usual=bool(org_avg and org_avg > 0 and seconds > org_avg * 1.5),
                )
            )
        out.sort(key=lambda r: r.avg_seconds, reverse=True)
        return ModuleTimeSpentResponse(modules=out, org_avg_seconds=org_avg)


def get_module_attempts_to_pass(
    organization_id: UUID,
    course_id: Optional[UUID] = None,
) -> ModuleAttemptsToPassResponse:
    """
    TODO(query-cost): load quiz + call attempts for org enrollments, then average
    attempts until first pass per module. Do not query per-question difficulty
    (nothing writes those rows yet). Fine at typical org size.
    """
    from app.models.hatch_call_attempts import HatchCallAttempt
    from app.models.hatch_enrollments import HatchEnrollment
    from app.models.hatch_module_progress import HatchModuleProgress
    from app.models.hatch_modules import HatchModule
    from app.models.hatch_quiz_attempts import HatchQuizAttempt

    with get_db_session() as db:
        prog_q = (
            db.query(HatchModuleProgress)
            .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
            .filter(HatchEnrollment.organization_id == organization_id)
        )
        if course_id is not None:
            prog_q = prog_q.filter(HatchEnrollment.course_id == course_id)
        progress_rows = prog_q.all()
        if not progress_rows:
            return ModuleAttemptsToPassResponse(modules=[])

        pids = [p.id for p in progress_rows]
        quizzes = (
            db.query(HatchQuizAttempt).filter(HatchQuizAttempt.module_progress_id.in_(pids)).all()
        )
        calls = (
            db.query(HatchCallAttempt).filter(HatchCallAttempt.module_progress_id.in_(pids)).all()
        )
        by_progress: dict = {p.id: [] for p in progress_rows}
        for a in quizzes:
            by_progress.setdefault(a.module_progress_id, []).append((a.created_at, a.passed))
        for a in calls:
            by_progress.setdefault(a.module_progress_id, []).append((a.created_at, a.passed))

        module_ids = list({p.module_id for p in progress_rows})
        modules = (
            db.query(HatchModule).filter(HatchModule.id.in_(module_ids)).all() if module_ids else []
        )
        meta = {m.id: m for m in modules}

        buckets: dict[UUID, list[int]] = {}
        for p in progress_rows:
            n = _attempts_until_first_pass(by_progress.get(p.id, []))
            if n is None:
                continue
            buckets.setdefault(p.module_id, []).append(n)

        out: list[ModuleAttemptsToPassRow] = []
        for mid, counts in buckets.items():
            m = meta.get(mid)
            out.append(
                ModuleAttemptsToPassRow(
                    module_id=str(mid),
                    module_title=(m.title if m else "Module") or "Module",
                    order_index=int(m.order_index or 0) if m else 0,
                    course_id=str(m.course_id) if m and m.course_id else None,
                    avg_attempts=round(sum(counts) / len(counts), 1),
                    reps_who_passed=len(counts),
                )
            )
        out.sort(key=lambda r: r.avg_attempts, reverse=True)
        return ModuleAttemptsToPassResponse(modules=out)
