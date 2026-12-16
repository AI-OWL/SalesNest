"""
Weekly intelligence report: aggregates training sessions + scores and optional LLM narrative.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from openai import AsyncOpenAI
from sqlalchemy import exists, func, or_
from sqlalchemy.orm import joinedload
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.database import get_db_session
from app.features.hatch_admin.analytics_range import AnalyticsWindow
from app.models import TrainingSession
from app.models.gamification import XpEvent
from app.models.session_scores import SessionScore

logger = logging.getLogger(__name__)

# --- In-memory cache (per process): key -> (expires_at_unix, payload dict) ---
_WEEKLY_INTEL_CACHE: Dict[str, tuple[float, dict]] = {}
_CACHE_TTL_SEC = 2 * 60 * 60


def _cache_key(user_id: str, window_suffix: str = "7d") -> str:
    return f"weekly_intel:{user_id}:{date.today().isoformat()}:{window_suffix}"


def _window_until(window: AnalyticsWindow) -> datetime:
    return datetime.combine(
        window.end + timedelta(days=1),
        datetime.min.time(),
        tzinfo=timezone.utc,
    )


def invalidate_weekly_intel_cache(user_id: str) -> None:
    """Drop all cached weekly intel entries for this user (any day)."""
    prefix = f"weekly_intel:{user_id}:"
    for k in list(_WEEKLY_INTEL_CACHE.keys()):
        if k.startswith(prefix):
            _WEEKLY_INTEL_CACHE.pop(k, None)


@dataclass
class SessionSummary:
    session_id: str
    title: str
    date: str
    time_of_day: str
    hour_of_day: int
    day_of_week: str
    duration_minutes: int
    overall_score: float
    skill_scores: dict
    outcome: Literal["strong", "average", "needs_work"]
    xp_earned: int
    persona_name: str
    call_direction: str
    top_strength_this_call: str
    top_weakness_this_call: str


@dataclass
class SkillTrend:
    skill_name: str
    this_week_avg: float
    last_week_avg: float
    delta: float
    trend: Literal["improving", "declining", "stable"]
    percentile_in_org: Optional[int] = None


@dataclass
class TimePatternInsight:
    best_hour_range: str
    best_day: str
    worst_hour_range: str
    avg_score_morning: float
    avg_score_afternoon: float
    avg_score_evening: float
    pattern_note: str


@dataclass
class WeeklyNarrative:
    headline: str
    summary: str
    what_went_well: List[str]
    what_needs_work: List[str]
    biggest_win: str
    biggest_opportunity: str
    momentum_label: str
    one_thing_to_do: str
    encouragement: str
    # Rich coaching layer (LLM); empty when unavailable or legacy cache
    detailed_analysis: str = ""
    skill_coaching: List[str] = field(default_factory=list)
    cross_call_patterns: List[str] = field(default_factory=list)
    next_week_playbook: List[str] = field(default_factory=list)


@dataclass
class WeeklyIntelligenceReport:
    user_id: str
    week_label: str
    generated_at: str
    total_sessions: int
    total_practice_minutes: int
    practice_days: List[str]
    streak_days: int
    xp_earned_this_week: int
    sessions: List[SessionSummary]
    skill_trends: List[SkillTrend]
    overall_score_this_week: float
    overall_score_last_week: float
    score_delta: float
    time_pattern: TimePatternInsight
    narrative: Optional[WeeklyNarrative]
    heatmap: List[dict]
    narrative_pending: bool = False


SKILL_KEYS = [
    "tonality",
    "pacing",
    "objection_handling",
    "talk_listen_ratio",
]


def _float_or_zero(x: Any) -> float:
    try:
        return float(x or 0)
    except (TypeError, ValueError):
        return 0.0


def _session_title(meta: Optional[dict], persona_name: Optional[str]) -> str:
    if isinstance(meta, dict):
        t = meta.get("scenario_title") or meta.get("title")
        if t:
            return str(t)
    if persona_name:
        return f"Practice — {persona_name}"
    return "Voice practice"


def _call_direction(meta: Optional[dict]) -> str:
    if not isinstance(meta, dict):
        return "outbound"
    d = meta.get("call_direction") or meta.get("practice_call_direction")
    if d in ("inbound", "outbound"):
        return str(d)
    return "outbound"


def _outcome(overall: float) -> Literal["strong", "average", "needs_work"]:
    if overall >= 75:
        return "strong"
    if overall >= 55:
        return "average"
    return "needs_work"


def _skill_dict_from_score(score: Optional[SessionScore]) -> dict:
    if not score:
        return {k: 0.0 for k in SKILL_KEYS}
    return {
        "tonality": _float_or_zero(score.tonality_score),
        "pacing": _float_or_zero(score.pacing_score),
        "objection_handling": _float_or_zero(score.objection_handling_score),
        "talk_listen_ratio": _float_or_zero(score.talk_listen_ratio),
    }


def _top_strength_weakness(
    skill_scores: dict, strengths: Optional[List[str]], improvements: Optional[List[str]]
) -> tuple[str, str]:
    ts = list(strengths or [])
    tw = list(improvements or [])
    if ts:
        top_s = str(ts[0])
    else:
        best_k = max(SKILL_KEYS, key=lambda k: skill_scores.get(k, 0))
        top_s = best_k.replace("_", " ").title()
    if tw:
        top_w = str(tw[0])
    else:
        worst_k = min(SKILL_KEYS, key=lambda k: skill_scores.get(k, 0))
        top_w = worst_k.replace("_", " ").title()
    return top_s, top_w


def _summarize_session(row: TrainingSession, xp_map: Dict[str, int]) -> SessionSummary:
    meta = row.session_metadata if isinstance(row.session_metadata, dict) else {}
    persona_name = row.persona.name if row.persona else "AI Customer"
    title = _session_title(meta, persona_name)
    completed = row.completed_at or row.started_at
    if completed is None:
        completed = datetime.now(timezone.utc)
    if completed.tzinfo is None:
        completed = completed.replace(tzinfo=timezone.utc)
    else:
        completed = completed.astimezone(timezone.utc)
    hour = completed.hour
    time_of_day = completed.strftime("%I:%M %p").lstrip("0")
    day_of_week = completed.strftime("%A")
    dur_sec = row.duration_seconds or 0
    duration_minutes = max(1, int(round(dur_sec / 60))) if dur_sec else 0
    score = row.scores
    overall = _float_or_zero(score.overall_score) if score else 0.0
    skills = _skill_dict_from_score(score)
    st_list = list(score.strengths or []) if score else []
    im_list = list(score.improvements or []) if score else []
    ts, tw = _top_strength_weakness(skills, st_list, im_list)
    sid = str(row.id)
    xp = int(xp_map.get(sid, 0))
    if xp == 0 and overall > 0:
        xp = max(0, min(150, int(round(overall * 0.75))))
    return SessionSummary(
        session_id=sid,
        title=title,
        date=completed.date().isoformat(),
        time_of_day=time_of_day,
        hour_of_day=hour,
        day_of_week=day_of_week,
        duration_minutes=duration_minutes,
        overall_score=overall,
        skill_scores=skills,
        outcome=_outcome(overall),
        xp_earned=xp,
        persona_name=persona_name,
        call_direction=_call_direction(meta),
        top_strength_this_call=ts,
        top_weakness_this_call=tw,
    )


def _session_counts_toward_performance(row: TrainingSession) -> bool:
    """Incomplete / unavailable practice must not dilute or invent manager averages."""
    meta = getattr(row, "session_metadata", None)
    if not isinstance(meta, dict):
        meta = getattr(row, "metadata", None)
    if not isinstance(meta, dict):
        return True
    status = str(meta.get("evaluation_status") or "").strip().lower()
    if status in ("incomplete", "evaluation_unavailable"):
        return False
    if meta.get("overall_score_suppressed") is True:
        return False
    return True


def _avg_scores_for_sessions(rows: List[TrainingSession]) -> Dict[str, float]:
    acc = {k: 0.0 for k in SKILL_KEYS}
    acc["overall"] = 0.0
    n = 0
    for row in rows:
        if not row.scores:
            continue
        if not _session_counts_toward_performance(row):
            continue
        n += 1
        s = row.scores
        acc["overall"] += _float_or_zero(s.overall_score)
        acc["tonality"] += _float_or_zero(s.tonality_score)
        acc["pacing"] += _float_or_zero(s.pacing_score)
        acc["objection_handling"] += _float_or_zero(s.objection_handling_score)
        acc["talk_listen_ratio"] += _float_or_zero(s.talk_listen_ratio)
    if n == 0:
        return {k: 0.0 for k in list(acc.keys())}
    return {k: round(acc[k] / n, 2) for k in acc}


def _compute_skill_trends(
    this_week: List[TrainingSession], last_week: List[TrainingSession]
) -> List[SkillTrend]:
    this_av = _avg_scores_for_sessions(this_week)
    last_av = _avg_scores_for_sessions(last_week)
    trends: List[SkillTrend] = []
    for k in SKILL_KEYS:
        t = this_av.get(k, 0.0)
        l = last_av.get(k, 0.0)
        delta = round(t - l, 2)
        if delta > 0.5:
            trend: Literal["improving", "declining", "stable"] = "improving"
        elif delta < -0.5:
            trend = "declining"
        else:
            trend = "stable"
        trends.append(
            SkillTrend(
                skill_name=k,
                this_week_avg=t,
                last_week_avg=l,
                delta=delta,
                trend=trend,
                percentile_in_org=None,
            )
        )
    trends.sort(key=lambda x: abs(x.delta), reverse=True)
    return trends


def _compute_time_patterns(summaries: List[SessionSummary]) -> TimePatternInsight:
    if not summaries:
        return TimePatternInsight(
            best_hour_range="—",
            best_day="—",
            worst_hour_range="—",
            avg_score_morning=0.0,
            avg_score_afternoon=0.0,
            avg_score_evening=0.0,
            pattern_note="No sessions yet this week — schedule a short practice block when your energy is highest.",
        )

    by_hour: Dict[int, List[float]] = {h: [] for h in range(24)}
    by_weekday: Dict[str, List[float]] = {}
    for s in summaries:
        by_hour.setdefault(s.hour_of_day, []).append(s.overall_score)
        by_weekday.setdefault(s.day_of_week, []).append(s.overall_score)

    def bucket_avg(lo: int, hi: int) -> float:
        scores = []
        for h in range(lo, hi + 1):
            scores.extend(by_hour.get(h, []))
        if not scores:
            return 0.0
        return round(sum(scores) / len(scores), 1)

    morn = bucket_avg(6, 11)
    aft = bucket_avg(12, 17)
    eve = bucket_avg(18, 21)

    best_h = max(
        range(24), key=lambda h: (sum(by_hour[h]) / len(by_hour[h])) if by_hour[h] else -1.0
    )
    hours_with_data = [h for h in range(24) if by_hour[h]]
    if hours_with_data:
        worst_h = min(
            hours_with_data,
            key=lambda h: sum(by_hour[h]) / len(by_hour[h]),
        )
    else:
        worst_h = 12
    best_range = (
        f"{best_h % 12 or 12}:00–{(best_h + 1) % 12 or 12}:00 {'AM' if best_h < 12 else 'PM'}"
    )
    worst_range = (
        f"{worst_h % 12 or 12}:00–{(worst_h + 1) % 12 or 12}:00 {'AM' if worst_h < 12 else 'PM'}"
    )

    best_day = max(by_weekday.keys(), key=lambda d: sum(by_weekday[d]) / len(by_weekday[d]))

    hi_bucket = max([("morning", morn), ("afternoon", aft), ("evening", eve)], key=lambda x: x[1])
    pattern_note = (
        f"You averaged {hi_bucket[1]:.0f} in the {hi_bucket[0]} — lean into that window next week."
        if hi_bucket[1] > 0
        else "More practice data will reveal your best time of day."
    )

    return TimePatternInsight(
        best_hour_range=best_range,
        best_day=best_day,
        worst_hour_range=worst_range,
        avg_score_morning=morn,
        avg_score_afternoon=aft,
        avg_score_evening=eve,
        pattern_note=pattern_note,
    )


def _compute_streak_days(heatmap: List[dict], today: Optional[date] = None) -> int:
    """
    Same Snapchat-style streak as sidebar gamification:
    alive if last practice was today or yesterday; then count consecutive days back.
    """
    from app.features.gamification.engine import voice_practice_streak_from_dates

    practice_dates = {
        date.fromisoformat(str(day["date"]))
        for day in heatmap
        if (int(day.get("minutes") or 0) > 0 or int(day.get("sessions") or 0) > 0)
        and day.get("date")
    }
    return voice_practice_streak_from_dates(
        practice_dates, today or datetime.now(timezone.utc).date()
    )


def _session_activity_ts():
    return func.coalesce(
        TrainingSession.completed_at,
        TrainingSession.started_at,
        TrainingSession.created_at,
    )


def _fetch_sessions_range(
    db, user_id: str, start: datetime, end: datetime
) -> List[TrainingSession]:
    uid = UUID(user_id) if isinstance(user_id, str) else user_id
    activity = _session_activity_ts()
    has_score = exists().where(
        SessionScore.session_id == TrainingSession.id,
        SessionScore.overall_score.isnot(None),
    )
    return (
        db.query(TrainingSession)
        .options(
            joinedload(TrainingSession.scores),
            joinedload(TrainingSession.persona),
        )
        .filter(TrainingSession.user_id == uid)
        .filter(activity.isnot(None), activity >= start, activity < end)
        .filter(
            or_(
                func.lower(func.coalesce(TrainingSession.status, "")) == "completed",
                has_score,
            )
        )
        .order_by(activity.desc())
        .all()
    )


def _xp_by_session(db, user_id: str, start: datetime, end: datetime) -> Dict[str, int]:
    uid = UUID(user_id) if isinstance(user_id, str) else user_id
    rows = (
        db.query(XpEvent)
        .filter(
            XpEvent.user_id == uid,
            XpEvent.event_type == "training",
            XpEvent.created_at >= start,
            XpEvent.created_at < end,
        )
        .all()
    )
    out: Dict[str, int] = {}
    for r in rows:
        sid = r.source_id
        if sid:
            out[str(sid)] = int(r.xp_amount or 0)
    return out


def _heatmap_30_days(db, user_id: str, now: datetime) -> List[dict]:
    """
    30-day practice map using the same trained-day definition as sidebar streaks
    (training XP days ∪ Hatch course progress), with session volume for intensity.
    """
    from app.features.gamification.engine import trained_dates_for_user

    uid = UUID(user_id) if isinstance(user_id, str) else user_id
    start = now - timedelta(days=29)
    trained_dates = trained_dates_for_user(db, str(uid))
    rows = (
        db.query(TrainingSession)
        .filter(
            TrainingSession.user_id == uid,
            TrainingSession.status == "completed",
            TrainingSession.completed_at.isnot(None),
            TrainingSession.completed_at >= start,
            TrainingSession.completed_at <= now,
        )
        .all()
    )
    by_d: Dict[str, Dict[str, int]] = {}
    for r in rows:
        c = r.completed_at
        if c is None:
            continue
        if c.tzinfo is None:
            c = c.replace(tzinfo=timezone.utc)
        dkey = c.astimezone(timezone.utc).date().isoformat()
        cell = by_d.setdefault(dkey, {"minutes": 0, "sessions": 0})
        cell["sessions"] += 1
        cell["minutes"] += max(0, int(round((r.duration_seconds or 0) / 60)))
    heatmap: List[dict] = []
    today = (
        now.astimezone(timezone.utc).date()
        if now.tzinfo
        else now.replace(tzinfo=timezone.utc).date()
    )
    for i in range(29, -1, -1):
        d = today - timedelta(days=i)
        ds = d.isoformat()
        cell = by_d.get(ds, {"minutes": 0, "sessions": 0}).copy()
        # Course-progress trained days with no completed session still count.
        if cell["sessions"] <= 0 and d in trained_dates:
            cell["sessions"] = 1
        heatmap.append({"date": ds, "minutes": cell["minutes"], "sessions": cell["sessions"]})
    return heatmap


def _report_to_dict(r: WeeklyIntelligenceReport) -> dict:
    def narr(n: Optional[WeeklyNarrative]) -> Optional[dict]:
        return None if n is None else asdict(n)

    return {
        "user_id": r.user_id,
        "week_label": r.week_label,
        "generated_at": r.generated_at,
        "total_sessions": r.total_sessions,
        "total_practice_minutes": r.total_practice_minutes,
        "practice_days": r.practice_days,
        "streak_days": r.streak_days,
        "xp_earned_this_week": r.xp_earned_this_week,
        "sessions": [asdict(s) for s in r.sessions],
        "skill_trends": [asdict(t) for t in r.skill_trends],
        "overall_score_this_week": r.overall_score_this_week,
        "overall_score_last_week": r.overall_score_last_week,
        "score_delta": r.score_delta,
        "time_pattern": asdict(r.time_pattern),
        "narrative": narr(r.narrative),
        "heatmap": r.heatmap,
        "narrative_pending": r.narrative_pending,
    }


class WeeklyIntelligenceService:
    async def get_report(
        self,
        user_id: str,
        *,
        skip_cache: bool = False,
        window: Optional[AnalyticsWindow] = None,
    ) -> dict:
        suffix = (
            f"{window.start.isoformat()}:{window.end.isoformat()}" if window is not None else "7d"
        )
        key = _cache_key(user_id, suffix)
        now = time.time()
        if skip_cache:
            _WEEKLY_INTEL_CACHE.pop(key, None)
        elif key in _WEEKLY_INTEL_CACHE:
            exp, payload = _WEEKLY_INTEL_CACHE[key]
            if now < exp:
                return payload

        payload = await self._build_report(user_id, window=window)

        _WEEKLY_INTEL_CACHE[key] = (now + _CACHE_TTL_SEC, payload)
        return payload

    async def _build_report(
        self, user_id: str, *, window: Optional[AnalyticsWindow] = None
    ) -> dict:
        now = datetime.now(timezone.utc)
        if window is not None:
            week_start = window.start_dt
            period_end = min(now, _window_until(window))
            span = timedelta(days=max(1, window.days))
            prev_week_start = week_start - span
        else:
            week_start = now - timedelta(days=7)
            period_end = now
            prev_week_start = now - timedelta(days=14)
        xp_start = week_start

        def _sync_load() -> tuple[
            List[SessionSummary],
            List[SkillTrend],
            List[dict],
            Dict[str, int],
            float,
            float,
        ]:
            """All ORM access must finish before the session closes (avoid DetachedInstanceError)."""

            def avg_overall(rows: List[TrainingSession]) -> float:
                if not rows:
                    return 0.0
                sc = []
                for r in rows:
                    if not _session_counts_toward_performance(r):
                        continue
                    if r.scores and r.scores.overall_score is not None:
                        sc.append(_float_or_zero(r.scores.overall_score))
                if not sc:
                    return 0.0
                return round(sum(sc) / len(sc), 1)

            with get_db_session() as db:
                tw = _fetch_sessions_range(db, user_id, week_start, period_end)
                lw = _fetch_sessions_range(db, user_id, prev_week_start, week_start)
                hm = _heatmap_30_days(db, user_id, now)
                xp_map = _xp_by_session(db, user_id, xp_start, period_end)
                summaries = [_summarize_session(s, xp_map) for s in tw]
                skill_trends = _compute_skill_trends(tw, lw)
                this_avg = avg_overall(tw)
                last_avg = avg_overall(lw)
                return summaries, skill_trends, hm, xp_map, this_avg, last_avg

        summaries, skill_trends, heatmap, xp_map, this_avg, last_avg = await run_in_threadpool(
            _sync_load
        )

        time_pattern = _compute_time_patterns(summaries)

        delta = round(this_avg - last_avg, 1)

        total_minutes = sum(s.duration_minutes for s in summaries)
        dow_order = [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
        ]
        practice_days = sorted(
            {s.day_of_week for s in summaries},
            key=lambda d: dow_order.index(d) if d in dow_order else 99,
        )
        streak_days = _compute_streak_days(heatmap, today=now.date())
        xp_sum = sum(xp_map.values())
        if xp_sum == 0:
            xp_sum = sum(s.xp_earned for s in summaries)

        week_label = f"{week_start.strftime('%b %d')} – {period_end.strftime('%b %d')}"

        report = WeeklyIntelligenceReport(
            user_id=user_id,
            week_label=week_label,
            generated_at=now.isoformat(),
            total_sessions=len(summaries),
            total_practice_minutes=total_minutes,
            practice_days=practice_days,
            streak_days=streak_days,
            xp_earned_this_week=xp_sum,
            sessions=summaries,
            skill_trends=skill_trends,
            overall_score_this_week=this_avg,
            overall_score_last_week=last_avg,
            score_delta=delta,
            time_pattern=time_pattern,
            narrative=None,
            heatmap=heatmap,
            narrative_pending=False,
        )

        narrative, pending = await self._generate_narrative_llm(
            summaries,
            skill_trends,
            time_pattern,
            this_avg,
            last_avg,
            delta,
            streak_days=streak_days,
            xp_earned=xp_sum,
            practice_days=practice_days,
            total_practice_minutes=total_minutes,
        )
        report.narrative = narrative
        report.narrative_pending = pending

        return _report_to_dict(report)

    async def _generate_narrative_llm(
        self,
        sessions: List[SessionSummary],
        skill_trends: List[SkillTrend],
        time_pattern: TimePatternInsight,
        this_avg: float,
        last_avg: float,
        delta: float,
        *,
        streak_days: int,
        xp_earned: int,
        practice_days: List[str],
        total_practice_minutes: int,
    ) -> tuple[Optional[WeeklyNarrative], bool]:
        if not settings.OPENAI_API_KEY:
            return (
                self._fallback_narrative(
                    sessions,
                    this_avg,
                    delta,
                    streak_days=streak_days,
                    xp_earned=xp_earned,
                    practice_days=practice_days,
                    total_practice_minutes=total_practice_minutes,
                    skill_trends=skill_trends,
                    time_pattern=time_pattern,
                ),
                False,
            )

        system_prompt = (
            "You are Marcus, a senior sales performance coach with 27 years of experience.\n"
            "You are generating a WEEKLY PERFORMANCE INTELLIGENCE BRIEF for a sales rep who practices "
            "voice calls against AI personas.\n"
            "Ground every claim in the numeric data provided. Quote patterns (time of day, score bands, "
            "skills) when relevant. No generic platitudes.\n"
            "Return ONLY valid JSON with exactly these keys:\n"
            "- headline: short punchy title (max 12 words)\n"
            "- summary: 2–3 sentences; the executive snapshot\n"
            "- detailed_analysis: 3–6 dense paragraphs covering: (1) how the week felt relative to "
            "trends, (2) what the call list and scores imply about execution, (3) skill-by-skill "
            "interpretation using trends, (4) timing/consistency (practice days, streak, best window), "
            "(5) concrete risks if they do not adjust. Use plain sentences; no markdown.\n"
            "- what_went_well: array of exactly 3 specific bullet strings\n"
            "- what_needs_work: array of exactly 3 specific bullet strings\n"
            "- skill_coaching: array of exactly 4 strings — one each for tonality, pacing, "
            "objection_handling, talk_listen_ratio — each 2–3 sentences naming their numbers and one drill\n"
            "- cross_call_patterns: array of 3–5 bullet strings about recurring behaviors across calls\n"
            "- next_week_playbook: array of exactly 4 numbered-ready actions (specific, time-bound)\n"
            "- biggest_win: one sentence\n"
            "- biggest_opportunity: one sentence\n"
            "- one_thing_to_do: single highest-leverage habit for the next 7 days\n"
            "- encouragement: one short supportive closing line\n"
            "- momentum_label: exactly one of "
            '"On a Roll 🔥", "Building 📈", "Steady 💪", "Needs Push ⚠️"\n'
            "If there are 0 sessions: shorten detailed_analysis to 2 paragraphs; focus on starting protocol, "
            "not fake praise."
        )

        session_data = [
            {
                "title": s.title,
                "day": s.day_of_week,
                "time": s.time_of_day,
                "hour": s.hour_of_day,
                "score": s.overall_score,
                "duration_min": s.duration_minutes,
                "skill_scores": s.skill_scores,
                "top_strength": s.top_strength_this_call,
                "top_weakness": s.top_weakness_this_call,
                "outcome": s.outcome,
                "call_direction": s.call_direction,
                "persona": s.persona_name,
            }
            for s in sessions
        ]
        skill_data = [
            {
                "skill": t.skill_name,
                "this_week": t.this_week_avg,
                "last_week": t.last_week_avg,
                "delta": t.delta,
                "trend": t.trend,
            }
            for t in skill_trends
        ]
        user_message = f"""Practice context (last 7 days):
- Sessions: {len(sessions)} | Minutes: {total_practice_minutes} | XP: {xp_earned} | Streak days: {streak_days}
- Practice days: {", ".join(practice_days) if practice_days else "none"}
- Overall score: {this_avg:.1f} (last week {last_avg:.1f}, delta {delta:+.1f})

Session-level data:
{json.dumps(session_data, indent=2)}

Skill trends (week over week):
{json.dumps(skill_data, indent=2)}

Time & rhythm:
{json.dumps(
            {
                "best_hour_range": time_pattern.best_hour_range,
                "worst_hour_range": time_pattern.worst_hour_range,
                "best_day": time_pattern.best_day,
                "morning_avg": time_pattern.avg_score_morning,
                "afternoon_avg": time_pattern.avg_score_afternoon,
                "evening_avg": time_pattern.avg_score_evening,
                "pattern_note": time_pattern.pattern_note,
            },
            indent=2,
        )}

If sessions is empty, still fill JSON keys with a respectful, direct plan to get the first reps in."""

        client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        try:
            resp = await asyncio.wait_for(
                client.chat.completions.create(
                    model="gpt-4o-mini",
                    temperature=0.45,
                    max_tokens=4096,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_message},
                    ],
                    response_format={"type": "json_object"},
                ),
                timeout=55.0,
            )
            content = (resp.choices[0].message.content or "").strip()
            data = json.loads(content)
            n = WeeklyNarrative(
                headline=str(data.get("headline") or "Your week in practice"),
                summary=str(data.get("summary") or ""),
                what_went_well=list(data.get("what_went_well") or [])[:5],
                what_needs_work=list(data.get("what_needs_work") or [])[:5],
                biggest_win=str(data.get("biggest_win") or ""),
                biggest_opportunity=str(data.get("biggest_opportunity") or ""),
                momentum_label=str(data.get("momentum_label") or "Steady 💪"),
                one_thing_to_do=str(data.get("one_thing_to_do") or ""),
                encouragement=str(data.get("encouragement") or ""),
                detailed_analysis=str(data.get("detailed_analysis") or ""),
                skill_coaching=list(data.get("skill_coaching") or [])[:6],
                cross_call_patterns=list(data.get("cross_call_patterns") or [])[:8],
                next_week_playbook=list(data.get("next_week_playbook") or [])[:8],
            )
            return n, False
        except asyncio.TimeoutError:
            logger.warning("Weekly intelligence narrative timed out")
            return None, True
        except Exception as e:
            logger.exception("Weekly intelligence narrative failed: %s", e)
            return (
                self._fallback_narrative(
                    sessions,
                    this_avg,
                    delta,
                    streak_days=streak_days,
                    xp_earned=xp_earned,
                    practice_days=practice_days,
                    total_practice_minutes=total_practice_minutes,
                    skill_trends=skill_trends,
                    time_pattern=time_pattern,
                ),
                False,
            )

    def _fallback_narrative(
        self,
        sessions: List[SessionSummary],
        this_avg: float,
        delta: float,
        *,
        streak_days: int = 0,
        xp_earned: int = 0,
        practice_days: Optional[List[str]] = None,
        total_practice_minutes: int = 0,
        skill_trends: Optional[List[SkillTrend]] = None,
        time_pattern: Optional[TimePatternInsight] = None,
    ) -> WeeklyNarrative:
        practice_days = practice_days or []
        skill_trends = skill_trends or []
        tp = time_pattern or TimePatternInsight(
            best_hour_range="—",
            best_day="—",
            worst_hour_range="—",
            avg_score_morning=0.0,
            avg_score_afternoon=0.0,
            avg_score_evening=0.0,
            pattern_note="",
        )

        def _skill_fallback_lines() -> List[str]:
            lines: List[str] = []
            by_name = {t.skill_name: t for t in skill_trends}
            for key, label in [
                ("tonality", "Tonality"),
                ("pacing", "Pacing"),
                ("objection_handling", "Objection handling"),
                ("talk_listen_ratio", "Talk / listen balance"),
            ]:
                t = by_name.get(key)
                if not t:
                    lines.append(
                        f"{label}: Not enough trend data yet — run two short sessions and compare scores."
                    )
                    continue
                lines.append(
                    f"{label}: Averaging {t.this_week_avg:.0f} this week vs {t.last_week_avg:.0f} last week "
                    f"({t.trend}). Drill one 5-minute block focused only on this skill before your next full scenario."
                )
            return lines

        if not sessions:
            return WeeklyNarrative(
                headline="Time to get your first reps in",
                summary=(
                    "No completed scored sessions in the last seven days. "
                    "Short, focused practice beats waiting for a perfect block of time."
                ),
                what_went_well=[
                    "You opened the app — that is the first rep.",
                    "Your streak data will light up as soon as you finish a call.",
                    "Consistency beats intensity; one 10-minute session counts.",
                ],
                what_needs_work=[
                    "Schedule one practice slot in the next 48 hours.",
                    "Pick a single scenario and run it twice — compare scores.",
                    "Review one call recording and note one fix for next time.",
                ],
                biggest_win="Showing up and planning your next session.",
                biggest_opportunity="Building a repeatable weekly practice habit.",
                momentum_label="Needs Push ⚠️",
                one_thing_to_do="Complete one scored practice session before Sunday.",
                encouragement="You've done hard things before — one short call is enough to start momentum.",
                detailed_analysis=(
                    "Without completed sessions we cannot infer skill or timing patterns — the dashboard is quiet "
                    "by design until you log real reps. "
                    "Start with a single scenario at a time of day when you are alert; keep the first call under "
                    "ten minutes so completion stays easy. "
                    "After each session, note one line: what felt strong and what felt shaky. "
                    "That loop turns the next week from guesswork into measurable improvement."
                ),
                skill_coaching=_skill_fallback_lines(),
                cross_call_patterns=[
                    "No call sample yet — patterns will appear after three or more scored sessions.",
                ],
                next_week_playbook=[
                    "Block two 10-minute practice windows on your calendar.",
                    "Run the same scenario twice back-to-back; compare overall and skill scores.",
                    "Pick one skill from your last scorecard and drill it in isolation before the next full call.",
                    "Log your intended practice days so streak and timing insights can activate.",
                ],
            )
        label = "Steady 💪"
        if delta >= 3:
            label = "On a Roll 🔥"
        elif delta >= 1:
            label = "Building 📈"
        elif delta <= -3:
            label = "Needs Push ⚠️"

        strong_days = ", ".join(practice_days) if practice_days else "multiple days"
        low_skill = min(skill_trends, key=lambda t: t.this_week_avg) if skill_trends else None
        weak_hint = (
            f"Lowest pillar right now is {low_skill.skill_name.replace('_', ' ')} "
            f"({low_skill.this_week_avg:.0f}). "
            if low_skill
            else ""
        )

        detailed = (
            f"This week you averaged {this_avg:.0f} across {len(sessions)} sessions "
            f"totaling about {total_practice_minutes} minutes, with {xp_earned} XP logged "
            f"and a {streak_days}-day streak on the calendar. "
            f"Versus last week your overall moved {delta:+.1f} points — treat that as signal, not noise. "
            f"{weak_hint}"
            f"You practiced on {strong_days}; your best-scoring window from the data is around "
            f"{tp.best_hour_range} on {tp.best_day}. "
            "Double down on that slot for harder personas, and use off-peak slots for skill drills only. "
            "Review one session where the score diverged from how it felt — calibration is how you tighten execution."
        )

        patterns: List[str] = []
        outbound = sum(1 for s in sessions if s.call_direction == "outbound")
        if outbound:
            patterns.append(
                f"{outbound} of {len(sessions)} sessions were outbound — bias coaching toward opener and gatekeeper talk tracks."
            )
        needs = [s for s in sessions if s.outcome == "needs_work"]
        if len(needs) >= max(2, len(sessions) // 3):
            patterns.append(
                f"{len(needs)} sessions landed in the 'needs work' band — prioritize clarity and pacing before adding more scenarios."
            )
        if len({s.day_of_week for s in sessions}) == 1 and len(sessions) >= 3:
            d0 = sessions[0].day_of_week
            patterns.append(
                f"All logged sessions clustered on {d0} — experiment with another weekday to test focus."
            )
        if not patterns:
            patterns.append(
                "Volume is healthy — shift focus from quantity to deliberate reps on your weakest pillar."
            )

        return WeeklyNarrative(
            headline="Here is your week at a glance",
            summary=(
                f"You averaged {this_avg:.0f} across {len(sessions)} sessions. "
                f"Compared with last week, your overall score moved by {delta:+.1f} points."
            ),
            what_went_well=[
                "You put real reps on the board this week.",
                "Your session volume gives us signal to coach against.",
                "Consistency is the lever — keep chaining days.",
            ],
            what_needs_work=[
                "Pick your lowest skill score and drill it once more.",
                "Replay one tough moment and try a different talk track.",
                "Shorten prep time so you can add one extra rep.",
            ],
            biggest_win="Completing practice sessions this week.",
            biggest_opportunity="Turning consistency into compounding skill gains.",
            momentum_label=label,
            one_thing_to_do="Run one extra focused rep on your weakest skill.",
            encouragement="Small improvements stack — show up again next week.",
            detailed_analysis=detailed,
            skill_coaching=_skill_fallback_lines(),
            cross_call_patterns=patterns[:5],
            next_week_playbook=[
                "Schedule three practice blocks using your strongest time-of-day window first.",
                f"Run two drills targeting {low_skill.skill_name.replace('_', ' ') if low_skill else 'your weakest skill'} before the next full scenario.",
                "Record intent before each call (goal + one success criterion) and score yourself after.",
                "End the week with one scenario you avoided — that is where the next jump hides.",
            ],
        )
