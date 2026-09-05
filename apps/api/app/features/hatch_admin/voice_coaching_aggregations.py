"""
Voice coaching command-center aggregations.

Built on top of the existing voice-live session join — does not rewrite the
core COUNT/GROUP BY queries in org_section_analytics.get_voice_live_analytics.
Adds skill trends, per-skill drill-down, priority why/action, effectiveness
proxies, and coachable moments from report-card highlights.

Training-module completion % (Hatch enrollment progress ↔ skill) is intentionally
left null until a dedicated join is added — see training_completion_pct notes.
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import Date, cast, func
from sqlalchemy.orm import Session

from app.features.hatch_admin.monitoring_schemas import (
    VoiceCoachableMoment,
    VoiceCoachingCommand,
    VoiceCoachingEffectivenessRow,
    VoiceCoachingFilterTile,
    VoiceCoachingPriorityRow,
    VoiceLiveRepRow,
    VoiceSkillCommandRow,
    VoiceSkillGap,
    VoiceSkillRepScore,
    VoiceSkillTrendPoint,
)
from app.models.profiles import Profile
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

_VOICE_DIMS = (
    ("tonality", "Tonality", SessionScore.tonality_score),
    ("pacing", "Pacing", SessionScore.pacing_score),
    ("objection_handling", "Objection handling", SessionScore.objection_handling_score),
)

# Hatch module format → skill category (manager_brief.py). Used when linking
# enrollment progress; completion % stays null until that join ships.
FORMAT_TO_SKILL = {
    "live_sim": "Objection handling",
    "quiz": "Product knowledge",
    "milestone": "Closing",
    "async": "Discovery",
}


def _norm_key(label: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", label.strip().lower()).strip("_")


def _as_float(value: Any) -> Optional[float]:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _score_expr():
    return func.coalesce(SessionReportCard.overall_score, SessionScore.overall_score)


def _trajectory(values: list[float]) -> tuple[str, Optional[float]]:
    if len(values) < 2:
        return "unknown", None
    mid = max(1, len(values) // 2)
    earlier = values[:mid]
    recent = values[mid:]
    if not earlier or not recent:
        return "unknown", None
    delta = round(
        (sum(recent) / len(recent)) - (sum(earlier) / len(earlier)),
        1,
    )
    if delta >= 4:
        return "improving", delta
    if delta <= -4:
        return "declining", delta
    return "flat", delta


def _first_name(full: Optional[str]) -> str:
    if not full or not str(full).strip():
        return "Rep"
    return str(full).strip().split()[0]


def _skill_action(
    *,
    label: str,
    avg: Optional[float],
    session_count: int,
    scored_rep_count: int,
    weak_reps: list[VoiceSkillRepScore],
    all_reps: list[VoiceSkillRepScore],
    trajectory: str,
    score_delta: Optional[float],
) -> str:
    if session_count <= 0 or scored_rep_count <= 0:
        names = ", ".join(_first_name(r.full_name) for r in all_reps[:3]) or "your team"
        return f"Assign {label} scenarios to {names}"

    if scored_rep_count == 1 and all_reps:
        only = _first_name(all_reps[0].full_name)
        return f"Only {only} has practiced this skill — assign {label} drills to the rest of the team"

    if trajectory == "improving" and score_delta is not None and all_reps:
        mover = max(all_reps, key=lambda r: r.score or 0)
        before = max(0, round((mover.score or 0) - abs(score_delta)))
        return (
            f"Improving — {_first_name(mover.full_name)} moved roughly "
            f"{before} → {round(mover.score or 0)} this period"
        )

    if avg is not None and avg < 60 and session_count >= max(5, scored_rep_count * 2):
        return (
            f"Review {label} training content — reps are practicing but not improving"
        )

    if 1 <= len(weak_reps) <= 2 and scored_rep_count >= 3:
        names = ", ".join(_first_name(r.full_name) for r in weak_reps)
        rest = [r for r in all_reps if (r.score or 0) >= 60]
        rest_avg = (
            round(sum(r.score or 0 for r in rest) / len(rest)) if rest else None
        )
        if rest_avg is not None:
            return f"Focus coaching on {names} — rest of team averages {rest_avg}"
        return f"Focus coaching on {names}"

    if avg is not None and avg < 60:
        return f"Schedule targeted {label} coaching for the weakest reps"
    return f"Keep reinforcing {label} — team is holding steady"


def build_skill_command(
    *,
    skill_gaps: list[VoiceSkillGap],
    per_rep: list[VoiceLiveRepRow],
    weekly_by_skill: dict[str, list[VoiceSkillTrendPoint]],
    last_practice: dict[tuple[str, str], datetime],
) -> list[VoiceSkillCommandRow]:
    """Enrich org skill_gaps with drill-down, trend, volume, and recommended action."""
    out: list[VoiceSkillCommandRow] = []
    for gap in skill_gaps:
        key = _norm_key(gap.label)
        reps: list[VoiceSkillRepScore] = []
        for rep in per_rep:
            hit = next(
                (g for g in (rep.skill_gaps or []) if _norm_key(g.label) == key),
                None,
            )
            if hit is None or hit.avg_score is None:
                continue
            lp = last_practice.get((rep.user_id, key))
            reps.append(
                VoiceSkillRepScore(
                    user_id=rep.user_id,
                    full_name=rep.full_name,
                    score=hit.avg_score,
                    sample_count=hit.sample_count,
                    last_practiced_at=lp,
                )
            )
        reps.sort(key=lambda r: (r.score is None, r.score if r.score is not None else 999))
        weak = [r for r in reps if r.score is not None and r.score < 60]
        trend = weekly_by_skill.get(key, [])
        trend_vals = [p.avg_score for p in trend if p.avg_score is not None]
        traj, delta = _trajectory([float(v) for v in trend_vals])
        session_count = sum(r.sample_count for r in reps)
        action = _skill_action(
            label=gap.label,
            avg=gap.avg_score,
            session_count=session_count,
            scored_rep_count=len(reps),
            weak_reps=weak,
            all_reps=reps,
            trajectory=traj,
            score_delta=delta,
        )
        out.append(
            VoiceSkillCommandRow(
                label=gap.label,
                avg_score=gap.avg_score,
                sample_count=gap.sample_count,
                session_count=session_count,
                scored_rep_count=len(reps),
                weak_rep_count=len(weak),
                trajectory=traj,
                score_delta=delta,
                trend=trend,
                recommended_action=action,
                # Deferred: Hatch enrollment progress join via FORMAT_TO_SKILL.
                training_completion_pct=None,
                training_completion_label=None,
                reps=reps,
            )
        )
    out.sort(
        key=lambda s: (
            s.avg_score is None,
            s.avg_score if s.avg_score is not None else 0,
            -s.session_count,
        )
    )
    return out


def fetch_skill_weekly_trends(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
) -> dict[str, list[VoiceSkillTrendPoint]]:
    """Org-level weekly avg per SessionScore dimension (additional query)."""
    week_col = cast(func.date_trunc("week", TrainingSession.created_at), Date)
    entities = [week_col.label("week")]
    for _key, _label, col in _VOICE_DIMS:
        entities.append(func.avg(col))
        entities.append(func.count(col))

    rows = (
        db.query(TrainingSession)
        .join(Profile, Profile.id == TrainingSession.user_id)
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .filter(Profile.organization_id == organization_id)
        .filter(TrainingSession.created_at >= start_dt)
        .filter(TrainingSession.created_at <= end_dt)
        .with_entities(*entities)
        .group_by(week_col)
        .order_by(week_col)
        .all()
    )

    by_skill: dict[str, list[VoiceSkillTrendPoint]] = {key: [] for key, _l, _c in _VOICE_DIMS}
    for row in rows:
        period = str(row[0])
        for i, (key, _label, _col) in enumerate(_VOICE_DIMS):
            avg_v = _as_float(row[1 + i * 2])
            n = int(row[2 + i * 2] or 0)
            if n <= 0:
                continue
            by_skill[key].append(
                VoiceSkillTrendPoint(
                    period=period,
                    avg_score=round(avg_v, 1) if avg_v is not None else None,
                    sample_count=n,
                )
            )
    # Map by norm key of display label too
    out: dict[str, list[VoiceSkillTrendPoint]] = {}
    for key, label, _col in _VOICE_DIMS:
        out[key] = by_skill.get(key, [])
        out[_norm_key(label)] = by_skill.get(key, [])
    return out


def fetch_last_skill_practice(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
) -> dict[tuple[str, str], datetime]:
    """Max created_at per (user_id, skill_key) where that dimension was scored."""
    out: dict[tuple[str, str], datetime] = {}
    for key, _label, col in _VOICE_DIMS:
        rows = (
            db.query(
                TrainingSession.user_id,
                func.max(TrainingSession.created_at),
            )
            .join(Profile, Profile.id == TrainingSession.user_id)
            .join(SessionScore, SessionScore.session_id == TrainingSession.id)
            .filter(Profile.organization_id == organization_id)
            .filter(TrainingSession.created_at >= start_dt)
            .filter(TrainingSession.created_at <= end_dt)
            .filter(col.isnot(None))
            .group_by(TrainingSession.user_id)
            .all()
        )
        for uid, ts in rows:
            if ts is None:
                continue
            out[(str(uid), key)] = ts
            out[(str(uid), _norm_key(_label))] = ts
    return out


def fetch_coachable_moments(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    limit_per_user: int = 3,
) -> dict[str, list[VoiceCoachableMoment]]:
    """Top miss/tip highlights from report cards (LLM timestamps — approximate)."""
    rows = (
        db.query(
            TrainingSession.id,
            TrainingSession.user_id,
            Profile.full_name,
            TrainingSession.created_at,
            SessionReportCard.highlights_json,
        )
        .join(Profile, Profile.id == TrainingSession.user_id)
        .join(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(Profile.organization_id == organization_id)
        .filter(TrainingSession.created_at >= start_dt)
        .filter(TrainingSession.created_at <= end_dt)
        .filter(SessionReportCard.highlights_json.isnot(None))
        .order_by(TrainingSession.created_at.desc())
        .all()
    )
    by_user: dict[str, list[VoiceCoachableMoment]] = defaultdict(list)
    for sid, uid, name, practiced_at, raw in rows:
        uid_s = str(uid)
        if len(by_user[uid_s]) >= limit_per_user:
            continue
        if not isinstance(raw, list):
            continue
        for item in raw:
            if len(by_user[uid_s]) >= limit_per_user:
                break
            if not isinstance(item, dict):
                continue
            mtype = str(item.get("type") or "tip").lower()
            if mtype == "win":
                continue
            label = str(item.get("label") or "").strip()
            note = str(item.get("coaching_note") or "").strip()
            quote = str(item.get("quote") or "").strip()
            if not label and not note:
                continue
            ts = item.get("timestamp_seconds")
            by_user[uid_s].append(
                VoiceCoachableMoment(
                    user_id=uid_s,
                    full_name=name,
                    label=label or note[:80] or "Coachable moment",
                    moment_type=mtype if mtype in ("miss", "tip") else "miss",
                    quote=quote or None,
                    coaching_note=note or None,
                    timestamp_seconds=int(ts) if ts is not None else None,
                    session_id=str(sid),
                    practiced_at=practiced_at,
                )
            )
    return by_user


def fetch_scored_touchpoints(
    db: Session,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
) -> list[tuple[str, Optional[str], datetime, float]]:
    """(user_id, full_name, created_at, score) for effectiveness before/after."""
    score = _score_expr()
    rows = (
        db.query(
            TrainingSession.user_id,
            Profile.full_name,
            TrainingSession.created_at,
            score,
        )
        .join(Profile, Profile.id == TrainingSession.user_id)
        .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(Profile.organization_id == organization_id)
        .filter(TrainingSession.created_at >= start_dt)
        .filter(TrainingSession.created_at <= end_dt)
        .filter(score.isnot(None))
        .order_by(TrainingSession.user_id, TrainingSession.created_at)
        .all()
    )
    out: list[tuple[str, Optional[str], datetime, float]] = []
    for uid, name, ts, sc in rows:
        if ts is None or sc is None:
            continue
        out.append((str(uid), name, ts, float(sc)))
    return out


def build_effectiveness(
    touchpoints: list[tuple[str, Optional[str], datetime, float]],
    per_rep: list[VoiceLiveRepRow],
) -> list[VoiceCoachingEffectivenessRow]:
    """Proxy coaching: 2 weeks before vs after each rep's mid scored session."""
    by_user: dict[str, list[tuple[datetime, float, Optional[str]]]] = defaultdict(list)
    for uid, name, ts, sc in touchpoints:
        by_user[uid].append((ts, sc, name))

    weak_by_user = {r.user_id: r.weakest_skill for r in per_rep}
    rows: list[VoiceCoachingEffectivenessRow] = []
    for uid, pts in by_user.items():
        if len(pts) < 2:
            continue
        pts.sort(key=lambda p: p[0])
        mid_idx = len(pts) // 2
        touch_at, _mid_score, name = pts[mid_idx]
        before_cut = touch_at - timedelta(days=14)
        after_cut = touch_at + timedelta(days=14)
        before = [sc for ts, sc, _ in pts if before_cut <= ts < touch_at]
        after = [sc for ts, sc, _ in pts if touch_at < ts <= after_cut]
        if not before:
            before = [sc for ts, sc, _ in pts[:mid_idx]]
        if not after:
            after = [sc for ts, sc, _ in pts[mid_idx + 1 :]]
        if not before or not after:
            continue
        b = round(sum(before) / len(before), 1)
        a = round(sum(after) / len(after), 1)
        delta = round(a - b, 1)
        skill = weak_by_user.get(uid)
        improved = delta >= 4
        stalled = delta <= 0 and len(pts) >= 3
        if improved:
            detail = (
                f"{_first_name(name)}: {skill or 'Overall'} went from {b:g} to {a:g} "
                f"after {touch_at.strftime('%b')} {touch_at.day} practice"
            )
        elif stalled:
            detail = (
                f"Coached repeatedly on {skill or 'practice'}, no score improvement — "
                f"try a different approach"
            )
        else:
            detail = (
                f"{_first_name(name)}: {skill or 'Overall'} {b:g} → {a:g} "
                f"({delta:+g}) around latest practice block"
            )
        rows.append(
            VoiceCoachingEffectivenessRow(
                user_id=uid,
                full_name=name,
                skill_label=skill,
                before_score=b,
                after_score=a,
                delta=delta,
                touchpoint_at=touch_at,
                improved=improved,
                stalled=stalled,
                detail=detail,
            )
        )
    rows.sort(key=lambda r: (not r.stalled, r.delta if r.delta is not None else 0))
    return rows[:12]


def _days_since(ts: Optional[datetime], now: datetime) -> Optional[int]:
    if ts is None:
        return None
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return max(0, int((now - ts).total_seconds() // 86400))


def build_priority_queue(
    *,
    per_rep: list[VoiceLiveRepRow],
    last_scored: dict[str, datetime],
    moments_by_user: dict[str, list[VoiceCoachableMoment]],
    volume_traj: dict[str, tuple[str, Optional[float]]],
    now: Optional[datetime] = None,
) -> tuple[list[VoiceCoachingPriorityRow], list[VoiceCoachingFilterTile]]:
    now = now or datetime.now(timezone.utc)
    queue: list[VoiceCoachingPriorityRow] = []

    buckets: dict[str, list[str]] = {
        "below_60": [],
        "declining": [],
        "idle": [],
        "unscored": [],
    }

    for rep in per_rep:
        tags: list[str] = []
        reasons: list[str] = []
        severity = 0
        avg = rep.avg_score
        traj, delta = volume_traj.get(rep.user_id, ("unknown", None))
        last_at = last_scored.get(rep.user_id)
        idle = _days_since(last_at, now)
        # Also idle if they practiced but last volume day is old — use last_at only
        if avg is not None and avg < 60:
            tags.append("below_60")
            severity += 90
            skill = rep.weakest_skill or "overall"
            reasons.append(f"Averaging {round(avg)} — weak on {skill}")
            buckets["below_60"].append(_first_name(rep.full_name))
        if traj == "declining" and delta is not None:
            tags.append("declining")
            severity += 55
            skill = rep.weakest_skill or "Score"
            reasons.append(f"{skill} dropped {abs(round(delta))} pts this period")
            buckets["declining"].append(_first_name(rep.full_name))
        if idle is not None and idle >= 5:
            tags.append("idle")
            severity += 40
            skill_bit = f" after weak {rep.weakest_skill}" if rep.weakest_skill else ""
            reasons.append(f"Idle {idle} days{skill_bit}")
            buckets["idle"].append(_first_name(rep.full_name))
        if rep.session_count > 0 and (rep.scored_sessions or 0) == 0:
            tags.append("unscored")
            severity += 35
            reasons.append("Practiced but never received a score")
            buckets["unscored"].append(_first_name(rep.full_name))
        if (
            rep.completed_sessions > 0
            and (rep.voice_sessions or 0) == 0
            and (rep.text_sessions or 0) > 0
        ):
            severity += 20
            reasons.append("Completed training text practice but never did a voice session")
        if avg is not None and avg < 70 and avg >= 60 and not tags:
            severity += 25
            reasons.append(f"Solid but soft ({round(avg)}) — reinforce before it slips")

        if severity <= 0 and not tags:
            continue

        why = reasons[0] if reasons else "Needs a coaching check-in"
        if len(reasons) > 1:
            why = f"{reasons[0]}; {reasons[1]}"

        if "below_60" in tags or severity >= 90:
            urgency = "red"
            action = "Schedule 1:1"
        elif "declining" in tags or "idle" in tags:
            urgency = "amber"
            action = (
                "Assign practice drill"
                if rep.weakest_skill
                else "Review session replay"
            )
        else:
            urgency = "neutral"
            action = "Review session replay"

        if moments_by_user.get(rep.user_id):
            action = "Review session replay"

        queue.append(
            VoiceCoachingPriorityRow(
                user_id=rep.user_id,
                full_name=rep.full_name,
                urgency=urgency,
                why=why,
                suggested_action=action,
                avg_score=avg,
                weakest_skill=rep.weakest_skill,
                weakest_score=rep.weakest_score,
                days_since_last_scored=idle,
                last_scored_at=last_at,
                filter_tags=tags,
                severity=severity,
                moments=moments_by_user.get(rep.user_id, [])[:3],
            )
        )

    queue.sort(
        key=lambda r: (
            -r.severity,
            r.avg_score if r.avg_score is not None else 999,
        )
    )

    tiles = [
        VoiceCoachingFilterTile(
            id="below_60",
            label="Below 60",
            count=len(buckets["below_60"]),
            hint="Reps averaging under the coaching threshold",
            people=buckets["below_60"][:4],
        ),
        VoiceCoachingFilterTile(
            id="declining",
            label="Declining",
            count=len(buckets["declining"]),
            hint="Score trend down vs earlier in the period",
            people=buckets["declining"][:4],
        ),
        VoiceCoachingFilterTile(
            id="idle",
            label="Idle 5d+",
            count=len(buckets["idle"]),
            hint="No scored practice in 5+ days",
            people=buckets["idle"][:4],
        ),
        VoiceCoachingFilterTile(
            id="unscored",
            label="Unscored",
            count=len(buckets["unscored"]),
            hint="Practiced without a grade",
            people=buckets["unscored"][:4],
        ),
    ]
    return queue, tiles


def volume_trajectories(
    per_rep: list[VoiceLiveRepRow],
) -> dict[str, tuple[str, Optional[float]]]:
    out: dict[str, tuple[str, Optional[float]]] = {}
    for rep in per_rep:
        scored = [
            float(p.avg_score)
            for p in (rep.volume_over_time or [])
            if p.avg_score is not None and p.sessions > 0
        ]
        out[rep.user_id] = _trajectory(scored)
    return out


def build_voice_coaching_command(
    db: Session,
    *,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    skill_gaps: list[VoiceSkillGap],
    per_rep: list[VoiceLiveRepRow],
) -> VoiceCoachingCommand:
    """Compose the coaching-tab command payload (extra queries only)."""
    weekly = fetch_skill_weekly_trends(db, organization_id, start_dt, end_dt)
    last_practice = fetch_last_skill_practice(db, organization_id, start_dt, end_dt)
    moments = fetch_coachable_moments(db, organization_id, start_dt, end_dt)
    touchpoints = fetch_scored_touchpoints(db, organization_id, start_dt, end_dt)
    last_scored_map: dict[str, datetime] = {}
    for uid, _n, ts, _sc in touchpoints:
        prev = last_scored_map.get(uid)
        if prev is None or ts > prev:
            last_scored_map[uid] = ts

    skill_command = build_skill_command(
        skill_gaps=skill_gaps,
        per_rep=per_rep,
        weekly_by_skill=weekly,
        last_practice=last_practice,
    )
    traj = volume_trajectories(per_rep)
    priority, tiles = build_priority_queue(
        per_rep=per_rep,
        last_scored=last_scored_map,
        moments_by_user=moments,
        volume_traj=traj,
    )
    effectiveness = build_effectiveness(touchpoints, per_rep)

    return VoiceCoachingCommand(
        filter_tiles=tiles,
        priority_queue=priority,
        effectiveness=effectiveness,
        skill_command=skill_command,
    )
