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
from datetime import date, datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import Date, and_, case, cast, func, or_, text
from sqlalchemy.orm import Session

from app.database import get_db_session
from app.features.hatch_admin.analytics_range import resolve_analytics_window
from app.features.hatch_admin.crm_field_intelligence import build_crm_field_intelligence
from app.features.hatch_admin.monitoring_schemas import (
    AnalyticsConversationRow,
    CrmIntegrationsAnalyticsResponse,
    CrmSyncHistoryRow,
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
from app.features.hatch_admin.voice_coaching_aggregations import build_voice_coaching_command
from app.features.hatch_admin.voice_delivery_aggregations import build_voice_delivery_analytics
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
_STALE_IN_PROGRESS = timedelta(hours=2)


def _stale_cutoff(now: Optional[datetime] = None) -> datetime:
    return (now or datetime.now(timezone.utc)) - _STALE_IN_PROGRESS


def _status_case_exprs(stale_cutoff: datetime):
    """Classify sessions into completed / in_progress / abandoned / dropped.

    TrainingSession.status is only in_progress | completed | abandoned.
    Dropped/failed is derived: zero-duration abandoned, or stale in_progress (>2h).
    """
    duration = TrainingSession.duration_seconds
    status = TrainingSession.status
    started = TrainingSession.started_at

    completed = case((status == "completed", 1), else_=0)
    in_progress = case(
        (and_(status == "in_progress", started >= stale_cutoff), 1),
        else_=0,
    )
    abandoned = case(
        (and_(status == "abandoned", duration.isnot(None), duration > 0), 1),
        else_=0,
    )
    dropped = case(
        (
            or_(
                and_(status == "abandoned", or_(duration.is_(None), duration == 0)),
                and_(status == "in_progress", started < stale_cutoff),
            ),
            1,
        ),
        else_=0,
    )
    return completed, in_progress, abandoned, dropped


def _dropped_rate_pct(dropped: int, practice: int) -> Optional[float]:
    if practice <= 0:
        return None
    return round(100.0 * dropped / practice, 1)


def _is_voice_session_case():
    return case(
        (
            or_(
                TrainingSession.session_type == "voice",
                TrainingSession.session_type.is_(None),
            ),
            1,
        ),
        else_=0,
    )


def _is_text_session_case():
    return case((TrainingSession.session_type == "text", 1), else_=0)


def _merge_radar_into_skill_acc(
    skill_acc: dict[str, dict[str, Any]],
    radar_points: list[tuple[str, str, float]],
) -> None:
    """Add radar skills only when the key is not already seeded from SessionScore dims."""
    for key, label, sc in radar_points:
        if key in skill_acc:
            continue
        bucket = skill_acc.setdefault(key, {"label": label, "sum": 0.0, "n": 0})
        bucket["sum"] += sc
        bucket["n"] += 1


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


def _voice_base(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    learner_user_ids: Optional[set[UUID]] = None,
):
    # TODO(query-cost): join training_sessions → profiles (org filter) + optional scores.
    # Index today is (user_id, started_at). Org filter is via profiles.organization_id.
    q = (
        db.query(TrainingSession)
        .join(Profile, Profile.id == TrainingSession.user_id)
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(Profile.organization_id == organization_id)
        .filter(TrainingSession.created_at >= start_dt)
        .filter(TrainingSession.created_at <= end_dt)
    )
    if learner_user_ids is not None:
        if not learner_user_ids:
            return q.filter(TrainingSession.user_id.in_([]))
        q = q.filter(TrainingSession.user_id.in_(learner_user_ids))
    return q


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


def _first_coaching_line(raw: Any) -> str | None:
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    if isinstance(raw, list):
        for item in raw:
            if isinstance(item, str) and item.strip():
                return item.strip()
            if isinstance(item, dict):
                text = (
                    item.get("text") or item.get("title") or item.get("point") or item.get("action")
                )
                if isinstance(text, str) and text.strip():
                    return text.strip()
    return None


def _recent_conversations(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    limit: int = 12,
    learner_user_ids: Optional[set[UUID]] = None,
) -> list[AnalyticsConversationRow]:
    """Latest practice conversations in the report window, for the analytics picker."""
    score = _score_expr()
    rows = (
        _voice_base(db, organization_id, start_dt, end_dt, learner_user_ids)
        .with_entities(
            TrainingSession.id,
            Profile.full_name,
            SessionReportCard.scenario_title,
            SessionReportCard.persona_name,
            SessionReportCard.headline,
            SessionReportCard.priority_coaching_points_json,
            SessionReportCard.recommended_next_scenario_title,
            TrainingSession.created_at,
            score,
            SessionScore.tonality_score,
            SessionScore.pacing_score,
            SessionScore.objection_handling_score,
        )
        .order_by(TrainingSession.created_at.desc())
        .limit(limit)
        .all()
    )
    out: list[AnalyticsConversationRow] = []
    for row in rows:
        dims = [
            ("Tonality", row[9]),
            ("Pacing", row[10]),
            ("Objection handling", row[11]),
        ]
        scored_dims = [(label, float(value)) for label, value in dims if value is not None]
        weak_label = None
        if scored_dims:
            weak_label = min(scored_dims, key=lambda pair: pair[1])[0]
        score_val = round(float(row[8]), 1) if row[8] is not None else None
        headline = (row[4] or "").strip()
        if headline:
            why = headline
        elif score_val is not None and weak_label:
            why = f"Score is {score_val:.0f}. The weak part was {weak_label}."
        elif score_val is not None:
            why = f"Score is {score_val:.0f} for this conversation."
        else:
            why = "This conversation does not have a score yet."
        improve = _first_coaching_line(row[5])
        if not improve and row[6]:
            improve = f"Practice {str(row[6]).strip()} next."
        if not improve and weak_label:
            improve = f"Run this scenario again and focus on {weak_label}."
        if not improve:
            improve = "Review this conversation before the next practice."
        title = (row[2] or "").strip() or "Practice"
        out.append(
            AnalyticsConversationRow(
                session_id=str(row[0]),
                rep_name=(row[1] or "").strip() or None,
                title=title,
                prospect_name=(row[3] or "").strip() or None,
                practiced_at=row[7],
                score=score_val,
                why=why,
                improve=improve,
            )
        )
    return out


def get_voice_live_analytics(
    organization_id: UUID,
    range_days: int = 30,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    *,
    learner_user_ids: Optional[set[UUID]] = None,
) -> VoiceLiveAnalyticsResponse:
    """Org voice/training-hub analytics via ~4–5 SQL aggregations (not N round-trips)."""
    window = resolve_analytics_window(range_days, start_date, end_date)
    if learner_user_ids is not None and len(learner_user_ids) == 0:
        return VoiceLiveAnalyticsResponse(range_days=window.days)
    with get_db_session() as db:
        score = _score_expr()
        stale_cutoff = _stale_cutoff()
        completed_c, in_progress_c, abandoned_c, dropped_c = _status_case_exprs(stale_cutoff)

        # --- Query 1: org status/type/score/band/dim summary ---
        summary_row = (
            _voice_base(
                db,
                organization_id,
                window.start_dt,
                window.end_dt,
                learner_user_ids,
            )
            .with_entities(
                func.count(TrainingSession.id),
                func.sum(completed_c),
                func.sum(in_progress_c),
                func.sum(abandoned_c),
                func.sum(dropped_c),
                func.sum(_is_voice_session_case()),
                func.sum(_is_text_session_case()),
                func.sum(case((score.isnot(None), 1), else_=0)),
                func.avg(score),
                func.avg(
                    case(
                        (
                            and_(
                                TrainingSession.duration_seconds.isnot(None),
                                TrainingSession.duration_seconds > 0,
                            ),
                            TrainingSession.duration_seconds,
                        ),
                        else_=None,
                    )
                ),
                func.sum(case((and_(score.isnot(None), score < 60), 1), else_=0)),
                func.sum(case((and_(score.isnot(None), score >= 60, score < 80), 1), else_=0)),
                func.sum(case((and_(score.isnot(None), score >= 80), 1), else_=0)),
                func.avg(SessionScore.tonality_score),
                func.avg(SessionScore.pacing_score),
                func.avg(SessionScore.objection_handling_score),
                func.count(SessionScore.tonality_score),
                func.count(SessionScore.pacing_score),
                func.count(SessionScore.objection_handling_score),
            )
            .first()
        )

        practice_sessions = int((summary_row[0] if summary_row else 0) or 0)
        completed_sessions = int((summary_row[1] if summary_row else 0) or 0)
        in_progress_sessions = int((summary_row[2] if summary_row else 0) or 0)
        abandoned_sessions = int((summary_row[3] if summary_row else 0) or 0)
        dropped_sessions = int((summary_row[4] if summary_row else 0) or 0)
        voice_sessions = int((summary_row[5] if summary_row else 0) or 0)
        text_sessions = int((summary_row[6] if summary_row else 0) or 0)
        scored_sessions = int((summary_row[7] if summary_row else 0) or 0)
        avg_f = (
            round(float(summary_row[8]), 1) if summary_row and summary_row[8] is not None else None
        )
        avg_duration_seconds = (
            int(round(float(summary_row[9])))
            if summary_row and summary_row[9] is not None
            else None
        )
        score_bands = _score_bands_from_counts(
            int((summary_row[10] if summary_row else 0) or 0),
            int((summary_row[11] if summary_row else 0) or 0),
            int((summary_row[12] if summary_row else 0) or 0),
        )
        dropped_rate_pct = _dropped_rate_pct(dropped_sessions, practice_sessions)

        skill_acc: dict[str, dict[str, Any]] = {}
        if summary_row:
            for i, (_key, label, _col) in enumerate(_VOICE_DIMS):
                avg_v = _as_float(summary_row[13 + i])
                n = int(summary_row[16 + i] or 0)
                if avg_v is None or n <= 0:
                    continue
                skill_acc[_norm_key(label)] = {"label": label, "sum": avg_v * n, "n": n}

        # --- Query 2: day volume (+ per-user) with avg score ---
        day_col = cast(TrainingSession.created_at, Date)
        user_day_rows = (
            _voice_base(
                db,
                organization_id,
                window.start_dt,
                window.end_dt,
                learner_user_ids,
            )
            .with_entities(
                TrainingSession.user_id,
                day_col.label("day"),
                func.count(TrainingSession.id),
                func.avg(score),
                func.sum(case((score.isnot(None), 1), else_=0)),
            )
            .group_by(TrainingSession.user_id, day_col)
            .order_by(day_col)
            .all()
        )
        volume_by_user: dict[Any, list[VoiceLiveDayPoint]] = defaultdict(list)
        day_agg: dict[str, dict[str, Any]] = {}
        for uid, day, cnt, avg, scored_n in user_day_rows:
            day_s = str(day)
            sessions_n = int(cnt or 0)
            scored_count = int(scored_n or 0)
            avg_score = round(float(avg), 1) if avg is not None else None
            volume_by_user[uid].append(
                VoiceLiveDayPoint(date=day_s, sessions=sessions_n, avg_score=avg_score)
            )
            bucket = day_agg.setdefault(day_s, {"sessions": 0, "score_sum": 0.0, "score_n": 0})
            bucket["sessions"] += sessions_n
            if avg is not None and scored_count > 0:
                # Weight by scored count so org avg matches session-level AVG(score).
                bucket["score_sum"] += float(avg) * scored_count
                bucket["score_n"] += scored_count

        volume = [
            VoiceLiveDayPoint(
                date=d,
                sessions=int(v["sessions"]),
                avg_score=(
                    round(float(v["score_sum"]) / float(v["score_n"]), 1) if v["score_n"] else None
                ),
            )
            for d, v in sorted(day_agg.items())
        ]

        # --- Query 3: per-rep aggregates (status / type / bands / dims) ---
        rep_rows = (
            _voice_base(
                db,
                organization_id,
                window.start_dt,
                window.end_dt,
                learner_user_ids,
            )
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
                func.sum(completed_c),
                func.sum(in_progress_c),
                func.sum(abandoned_c),
                func.sum(dropped_c),
                func.sum(case((score.isnot(None), 1), else_=0)),
                func.sum(_is_voice_session_case()),
                func.sum(_is_text_session_case()),
                func.sum(case((and_(score.isnot(None), score < 60), 1), else_=0)),
                func.sum(case((and_(score.isnot(None), score >= 60, score < 80), 1), else_=0)),
                func.sum(case((and_(score.isnot(None), score >= 80), 1), else_=0)),
            )
            .group_by(Profile.id, Profile.full_name)
            .all()
        )

        # --- Query 4: report cards for skill radar / focus themes ---
        card_rows = (
            _voice_base(
                db,
                organization_id,
                window.start_dt,
                window.end_dt,
                learner_user_ids,
            )
            .filter(SessionReportCard.id.isnot(None))
            .with_entities(TrainingSession.user_id, SessionReportCard.growth_insights_json)
            .all()
        )
        radar_by_user: dict[Any, dict[str, dict[str, Any]]] = defaultdict(dict)
        focus_counter: Counter[str] = Counter()
        focus_by_user: dict[Any, Counter[str]] = defaultdict(Counter)
        for uid, raw in card_rows:
            points = _radar_points(raw)
            _merge_radar_into_skill_acc(skill_acc, points)
            for key, label, sc in points:
                # Per-user radar always accumulates; dim merge happens when building rep_skill_acc.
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
                if key in rep_skill_acc:
                    continue
                rep_skill_acc[key] = {
                    "label": str(bucket["label"]),
                    "sum": float(bucket["sum"]),
                    "n": int(bucket["n"]),
                }
            dim_parts = [
                (str(v["label"]), round(float(v["sum"]) / float(v["n"]), 1))
                for v in rep_skill_acc.values()
                if v["n"]
            ]
            weak_label, weak_score = _weakest_pair(dim_parts)
            avg_rep = round(float(row[3]), 1) if row[3] is not None else None
            session_count = int(row[2] or 0)
            rep_dropped = int(row[13] or 0)
            per_rep.append(
                VoiceLiveRepRow(
                    user_id=str(uid),
                    full_name=row[1],
                    session_count=session_count,
                    completed_sessions=int(row[10] or 0),
                    in_progress_sessions=int(row[11] or 0),
                    abandoned_sessions=int(row[12] or 0),
                    dropped_sessions=rep_dropped,
                    dropped_rate_pct=_dropped_rate_pct(rep_dropped, session_count),
                    scored_sessions=int(row[14] or 0),
                    voice_sessions=int(row[15] or 0),
                    text_sessions=int(row[16] or 0),
                    avg_score=avg_rep,
                    weakest_skill=weak_label,
                    weakest_score=weak_score,
                    score_bands=_score_bands_from_counts(
                        int(row[17] or 0), int(row[18] or 0), int(row[19] or 0)
                    ),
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

        # --- Query 5 (+ assignment lookup): assigned scenario builder ---
        assigned_scenarios = _build_assigned_scenario_rows(
            db, organization_id, window.start_dt, window.end_dt
        )
        recent_conversations = _recent_conversations(
            db,
            organization_id,
            window.start_dt,
            window.end_dt,
            learner_user_ids=learner_user_ids,
        )

        # --- Coaching command aggregations (extra queries; does not rewrite Q1–5) ---
        coaching_command = build_voice_coaching_command(
            db,
            organization_id=organization_id,
            start_dt=window.start_dt,
            end_dt=window.end_dt,
            skill_gaps=skill_gaps,
            per_rep=per_rep,
        )
        voice_delivery = build_voice_delivery_analytics(
            db,
            organization_id=organization_id,
            start_dt=window.start_dt,
            end_dt=window.end_dt,
        )

        return VoiceLiveAnalyticsResponse(
            practice_sessions=practice_sessions,
            completed_sessions=completed_sessions,
            in_progress_sessions=in_progress_sessions,
            abandoned_sessions=abandoned_sessions,
            dropped_sessions=dropped_sessions,
            dropped_rate_pct=dropped_rate_pct,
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
            score_trend_over_time=volume,
            per_rep=per_rep,
            assigned_scenarios=assigned_scenarios,
            coaching_command=coaching_command,
            recent_conversations=recent_conversations,
            voice_delivery=voice_delivery,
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
        # Prefer windowed workspace run outcomes; blend in CRM last-sync only when
        # there are no workspace runs in the window (still label as period rate).
        sync_success_rate: Optional[float] = None
        sync_failure_rate: Optional[float] = None
        if ws_total > 0:
            sync_success_rate = round(100.0 * ws_ok / ws_total, 1)
            sync_failure_rate = round(100.0 * ws_fail / ws_total, 1)
        else:
            judged = [c for c in crm_rows if c.last_sync_status]
            if judged:
                ok = sum(1 for c in judged if (c.last_sync_status or "").lower() in _SYNC_OK)
                fail = sum(1 for c in judged if (c.last_sync_status or "").lower() in _SYNC_FAIL)
                sync_success_rate = round(100.0 * ok / len(judged), 1)
                sync_failure_rate = round(100.0 * fail / len(judged), 1)

        run_day_col = cast(WorkspaceSyncRun.started_at, Date)
        sync_runs_per_day = []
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
        ):
            runs = int(row[1] or 0)
            failures = int(row[2] or 0)
            fail_pct = round(100.0 * failures / runs, 1) if runs > 0 else None
            ok_pct = round(100.0 * (runs - failures) / runs, 1) if runs > 0 else None
            sync_runs_per_day.append(
                SyncRunsDayPoint(
                    date=str(row[0]),
                    runs=runs,
                    failures=failures,
                    events_ingested=int(row[3] or 0),
                    failure_rate_pct=fail_pct,
                    success_rate_pct=ok_pct,
                )
            )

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

        # Sync history: recent workspace runs + CRM last-sync snapshots (newest-first).
        history: list[CrmSyncHistoryRow] = []
        for c in crm_rows:
            if c.last_sync_at is None:
                continue
            deals, objections = _crm_dna_counts(c)
            st = (c.last_sync_status or "").lower()
            if st in _SYNC_FAIL:
                status = "failed"
            elif st in _SYNC_OK:
                status = "success"
            elif st:
                status = st
            else:
                status = "success"
            history.append(
                CrmSyncHistoryRow(
                    occurred_at=c.last_sync_at,
                    provider=c.provider,
                    kind="crm",
                    status=status,
                    deals_pulled=deals,
                    objections_extracted=objections,
                    events_ingested=None,
                    duration_seconds=None,
                )
            )

        run_rows = (
            db.query(WorkspaceSyncRun, WorkspaceConnection.provider)
            .join(
                WorkspaceConnection,
                WorkspaceConnection.id == WorkspaceSyncRun.connection_id,
            )
            .filter(WorkspaceSyncRun.organization_id == organization_id)
            .filter(WorkspaceSyncRun.started_at >= window.start_dt)
            .filter(WorkspaceSyncRun.started_at <= window.end_dt)
            .order_by(WorkspaceSyncRun.started_at.desc())
            .limit(20)
            .all()
        )
        for run, provider in run_rows:
            st = (run.status or "").lower()
            if st in _SYNC_FAIL:
                status = "failed"
            elif st in _SYNC_OK or st == "success":
                status = "success"
            else:
                status = st or "running"
            duration = None
            if run.started_at and run.finished_at:
                duration = max(0, int((run.finished_at - run.started_at).total_seconds()))
            history.append(
                CrmSyncHistoryRow(
                    occurred_at=run.started_at,
                    provider=str(provider or "workspace"),
                    kind="workspace",
                    status=status,
                    deals_pulled=None,
                    objections_extracted=None,
                    events_ingested=int(run.events_ingested or 0),
                    duration_seconds=duration,
                )
            )

        history.sort(
            key=lambda r: r.occurred_at or datetime.min.replace(tzinfo=timezone.utc), reverse=True
        )
        sync_history = history[:15]

        field_intelligence = build_crm_field_intelligence(
            db,
            organization_id=organization_id,
            start_dt=window.start_dt,
            end_dt=window.end_dt,
            deals_in_dna=deals_in_dna,
            objections_in_dna=objections_in_dna,
            connected_crms=connected_crms,
        )

        return CrmIntegrationsAnalyticsResponse(
            connected_crms=connected_crms,
            connected_workspaces=connected_workspaces,
            deals_in_dna=deals_in_dna,
            objections_in_dna=objections_in_dna,
            sync_errors=sync_errors,
            sync_success_rate=sync_success_rate,
            sync_failure_rate=sync_failure_rate,
            workspace_sync_runs=ws_total,
            workspace_events_ingested=workspace_events_ingested,
            sync_runs_per_day=sync_runs_per_day,
            connections=connections,
            sync_history=sync_history,
            range_days=window.days,
            field_intelligence=field_intelligence,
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


def get_org_windowed_call_scores(
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    learner_user_ids: Optional[set[UUID]] = None,
) -> tuple[Optional[float], list[tuple[str, str, float]]]:
    """Returns (org_avg_score, [(user_id, full_name, avg_score), ...]) from training sessions
    with coalesce(report_card.overall_score, session_score.overall_score) in the window.
    Only include reps with at least one scored session.
    """
    score = _score_expr()
    if learner_user_ids is not None and len(learner_user_ids) == 0:
        return None, []
    with get_db_session() as db:
        org_avg = (
            _voice_base(db, organization_id, start_dt, end_dt, learner_user_ids)
            .filter(score.isnot(None))
            .with_entities(func.avg(score))
            .scalar()
        )
        org_avg_f = round(float(org_avg), 1) if org_avg is not None else None

        rows = (
            _voice_base(db, organization_id, start_dt, end_dt, learner_user_ids)
            .filter(score.isnot(None))
            .with_entities(Profile.id, Profile.full_name, func.avg(score))
            .group_by(Profile.id, Profile.full_name)
            .all()
        )
        by_rep: list[tuple[str, str, float]] = []
        for uid, full_name, avg in rows:
            if avg is None:
                continue
            name = (full_name or "").strip() or "Rep"
            by_rep.append((str(uid), name, round(float(avg), 1)))
        by_rep.sort(key=lambda r: r[2])
        return org_avg_f, by_rep


_GENERIC_SCENARIO_TITLES = {
    "",
    "voice training",
    "hatch certification call",
    "practice",
    "live sim",
    "live simulation",
    "objections",
    "objection handling",
    "arena",
    "module",
    "untitled",
    "untitled objection",
}


def _objection_label_from_session(title: str | None, meta: Any) -> str:
    raw = (title or "").strip()
    if raw and raw.lower() not in _GENERIC_SCENARIO_TITLES:
        return raw
    md = meta if isinstance(meta, dict) else {}
    for key in ("objection", "objection_title", "scenario_title", "title"):
        val = str(md.get(key) or "").strip()
        if val and val.lower() not in _GENERIC_SCENARIO_TITLES:
            return val
    patterns = md.get("objection_patterns") or md.get("objection_triggers") or []
    if isinstance(patterns, list) and patterns:
        first = patterns[0]
        if isinstance(first, dict):
            val = str(first.get("objection") or first.get("text") or "").strip()
        else:
            val = str(first).strip()
        if val:
            return val
    return raw or "Untitled objection"


def get_objection_practice_breakdown(
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    learner_user_ids: Optional[set[UUID]] = None,
) -> list[tuple[str, str, str, float]]:
    """Scored practice rows as (objection_name, user_id, full_name, score)."""
    if learner_user_ids is not None and len(learner_user_ids) == 0:
        return []
    score = _score_expr()
    with get_db_session() as db:
        rows = (
            _voice_base(db, organization_id, start_dt, end_dt, learner_user_ids)
            .filter(score.isnot(None))
            .with_entities(
                SessionReportCard.scenario_title,
                TrainingSession.session_metadata,
                Profile.id,
                Profile.full_name,
                score,
            )
            .all()
        )
    out: list[tuple[str, str, str, float]] = []
    for title, meta, uid, full_name, avg in rows:
        if avg is None:
            continue
        label = _objection_label_from_session(title, meta)
        name = (full_name or "").strip() or "Rep"
        out.append((label, str(uid), name, round(float(avg), 1)))
    return out


_HUB_SKILL_FROM_KEY = {
    "tonality": "Tonality",
    "pacing": "Pacing",
    "objection_handling": "Objections",
    "objections": "Objections",
    "discovery": "Discovery",
    "closing": "Closing",
    "product_knowledge": "Product knowledge",
    "knowledge": "Product knowledge",
    "listening": "Listening",
}


def _hub_call_title(title: str | None, meta: Any) -> str:
    label = _objection_label_from_session(title, meta)
    if label.lower() in _GENERIC_SCENARIO_TITLES or label == "Untitled objection":
        return "Training Hub calls"
    return label


def get_training_hub_skill_samples(
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    learner_user_ids: Optional[set[UUID]] = None,
) -> list[tuple[str, str, str, str, float]]:
    """Training Hub call analysis as (skill, title, user_id, full_name, score)."""
    if learner_user_ids is not None and len(learner_user_ids) == 0:
        return []
    with get_db_session() as db:
        rows = (
            _voice_base(db, organization_id, start_dt, end_dt, learner_user_ids)
            .with_entities(
                SessionReportCard.scenario_title,
                TrainingSession.session_metadata,
                Profile.id,
                Profile.full_name,
                SessionScore.tonality_score,
                SessionScore.pacing_score,
                SessionScore.objection_handling_score,
                SessionReportCard.growth_insights_json,
            )
            .all()
        )
    out: list[tuple[str, str, str, str, float]] = []
    for title, meta, uid, full_name, tonality, pacing, objections, insights in rows:
        name = (full_name or "").strip() or "Rep"
        call_title = _hub_call_title(title, meta)
        emitted: set[str] = set()

        def _push(skill: str, raw: Any) -> None:
            val = _as_float(raw)
            if val is None:
                return
            out.append((skill, call_title, str(uid), name, round(val, 1)))
            emitted.add(skill)

        _push("Tonality", tonality)
        _push("Pacing", pacing)
        _push("Objections", objections)
        for key, label, sc in _radar_points(insights):
            skill = _HUB_SKILL_FROM_KEY.get(key) or _HUB_SKILL_FROM_KEY.get(_norm_key(label))
            if not skill:
                skill = (label or "").strip()
            if not skill or skill in emitted:
                continue
            _push(skill, sc)
    return out


def get_rep_score_trends(
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    learner_user_ids: Optional[set[UUID]] = None,
) -> list:
    """Per-rep daily score/session points in the window, plus week-over-week deltas."""
    from datetime import timedelta

    from app.features.hatch_admin.admin_analytics_schemas import RepTrendPoint, RepTrendRow

    if learner_user_ids is not None and len(learner_user_ids) == 0:
        return []
    score = _score_expr()
    day_col = cast(TrainingSession.created_at, Date)
    with get_db_session() as db:
        rows = (
            _voice_base(db, organization_id, start_dt, end_dt, learner_user_ids)
            .with_entities(
                Profile.id,
                Profile.full_name,
                day_col.label("day"),
                func.count(TrainingSession.id),
                func.avg(score),
            )
            .group_by(Profile.id, Profile.full_name, day_col)
            .order_by(day_col)
            .all()
        )

    by_user: dict[str, dict[str, Any]] = {}
    for uid, full_name, day, cnt, avg in rows:
        key = str(uid)
        bucket = by_user.setdefault(
            key,
            {
                "name": (full_name or "").strip() or "Rep",
                "points": [],
            },
        )
        day_str = day.isoformat() if hasattr(day, "isoformat") else str(day)
        bucket["points"].append(
            RepTrendPoint(
                date=day_str,
                avg_score=round(float(avg), 1) if avg is not None else None,
                sessions=int(cnt or 0),
            )
        )

    latest_end = end_dt.date() if isinstance(end_dt, datetime) else end_dt
    latest_start = latest_end - timedelta(days=6)
    prior_end = latest_start - timedelta(days=1)
    prior_start = prior_end - timedelta(days=6)

    def _week_avgs(points: list) -> tuple[Optional[float], int, Optional[float], int]:
        latest_scores: list[float] = []
        latest_sessions = 0
        prior_scores: list[float] = []
        prior_sessions = 0
        for p in points:
            try:
                d = date.fromisoformat(p.date)
            except ValueError:
                continue
            if latest_start <= d <= latest_end:
                latest_sessions += p.sessions
                if p.avg_score is not None:
                    latest_scores.append(float(p.avg_score))
            elif prior_start <= d <= prior_end:
                prior_sessions += p.sessions
                if p.avg_score is not None:
                    prior_scores.append(float(p.avg_score))
        latest_avg = round(sum(latest_scores) / len(latest_scores), 1) if latest_scores else None
        prior_avg = round(sum(prior_scores) / len(prior_scores), 1) if prior_scores else None
        return latest_avg, latest_sessions, prior_avg, prior_sessions

    out: list[RepTrendRow] = []
    for uid, meta in by_user.items():
        points = meta["points"]
        latest_avg, latest_sessions, prior_avg, prior_sessions = _week_avgs(points)
        wow_score = None
        if latest_avg is not None and prior_avg is not None:
            wow_score = round(latest_avg - prior_avg, 1)
        wow_sessions = latest_sessions - prior_sessions
        out.append(
            RepTrendRow(
                user_id=uid,
                name=meta["name"],
                points=points,
                wow_score_delta=wow_score,
                wow_sessions_delta=wow_sessions if (latest_sessions or prior_sessions) else None,
            )
        )
    out.sort(key=lambda r: (r.wow_score_delta is None, r.wow_score_delta or 0))
    return out


def get_module_time_spent(
    organization_id: UUID,
    course_id: Optional[UUID] = None,
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    learner_user_ids: Optional[set[UUID]] = None,
) -> ModuleTimeSpentResponse:
    """
    TODO(query-cost): AVG(hatch_module_progress.time_spent_seconds) grouped by module,
    org-filtered via hatch_enrollments. Skip zero-time rows so empty assignments
    don't pull the mean down. Fine at typical org size.
    When start_dt/end_dt are set, filter on progress.updated_at within the window.
    """
    if learner_user_ids is not None and len(learner_user_ids) == 0:
        return ModuleTimeSpentResponse(modules=[], org_avg_seconds=None)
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
        if learner_user_ids is not None:
            q = q.filter(HatchEnrollment.user_id.in_(learner_user_ids))
        if course_id is not None:
            q = q.filter(HatchEnrollment.course_id == course_id)
        if start_dt is not None:
            q = q.filter(HatchModuleProgress.updated_at >= start_dt)
        if end_dt is not None:
            q = q.filter(HatchModuleProgress.updated_at <= end_dt)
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
    start_dt: Optional[datetime] = None,
    end_dt: Optional[datetime] = None,
    learner_user_ids: Optional[set[UUID]] = None,
) -> ModuleAttemptsToPassResponse:
    """
    TODO(query-cost): load quiz + call attempts for org enrollments, then average
    attempts until first pass per module. Do not query per-question difficulty
    (nothing writes those rows yet). Fine at typical org size.
    When start_dt/end_dt are set, only count attempts created in the window.
    """
    if learner_user_ids is not None and len(learner_user_ids) == 0:
        return ModuleAttemptsToPassResponse(modules=[])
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
        if learner_user_ids is not None:
            prog_q = prog_q.filter(HatchEnrollment.user_id.in_(learner_user_ids))
        if course_id is not None:
            prog_q = prog_q.filter(HatchEnrollment.course_id == course_id)
        progress_rows = prog_q.all()
        if not progress_rows:
            return ModuleAttemptsToPassResponse(modules=[])

        pids = [p.id for p in progress_rows]
        quiz_q = db.query(HatchQuizAttempt).filter(HatchQuizAttempt.module_progress_id.in_(pids))
        call_q = db.query(HatchCallAttempt).filter(HatchCallAttempt.module_progress_id.in_(pids))
        if start_dt is not None:
            quiz_q = quiz_q.filter(HatchQuizAttempt.created_at >= start_dt)
            call_q = call_q.filter(HatchCallAttempt.created_at >= start_dt)
        if end_dt is not None:
            quiz_q = quiz_q.filter(HatchQuizAttempt.created_at <= end_dt)
            call_q = call_q.filter(HatchCallAttempt.created_at <= end_dt)
        quizzes = quiz_q.all()
        calls = call_q.all()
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
