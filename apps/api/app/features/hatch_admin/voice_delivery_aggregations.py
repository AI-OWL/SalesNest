"""
Org voice-delivery practice aggregates for Training Hub analytics.

Maps real SessionScore / report-card / skill-event signals onto the Skill (A)
vs Style (B) delivery framework used in coaching. Style values are descriptive —
never used as pass/fail grades.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.features.delivery_coaching.algorithms import (
    FILLER_PER_MINUTE,
    INTERRUPTION_LIMIT,
    TRAILING_VOLUME_FLOOR,
)
from app.features.hatch_admin.monitoring_schemas import (
    VoiceDeliveryAnalytics,
    VoiceDeliveryCategory,
    VoiceDeliveryParam,
    VoiceDeliveryRepSlice,
)
from app.models.delivery_coaching import SkillEvent
from app.models.profiles import Profile
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

_AUDIO_SCORE_KEYS = (
    "vocal_confidence",
    "energy_enthusiasm",
    "speaking_pace",
    "filler_words",
    "pause_quality",
    "overall_vocal",
)

# Taxonomy shown in admin / rep Training Hub voice practice UI.
_PARAM_META: dict[str, dict[str, str]] = {
    "speaking_pace": {
        "label": "Speaking pace",
        "category": "pace_rhythm",
        "category_title": "Pace & rhythm",
        "track": "skill",
        "captures": "Whether the rep slows on key points vs rushing filler content.",
        "value_kind": "score",
    },
    "pause_quality": {
        "label": "Pause quality",
        "category": "pace_rhythm",
        "category_title": "Pace & rhythm",
        "track": "skill",
        "captures": "Comfort with silence after a question — rushing to fill vs composure.",
        "value_kind": "score",
    },
    "speech_rate_wpm": {
        "label": "Speech rate",
        "category": "pace_rhythm",
        "category_title": "Pace & rhythm",
        "track": "style",
        "captures": "Natural talking speed (words per minute).",
        "value_kind": "wpm",
    },
    "vocal_confidence": {
        "label": "Vocal confidence",
        "category": "pitch_intonation",
        "category_title": "Pitch & intonation",
        "track": "style",
        "captures": "Steady, assured delivery vs tentative or upward-inflected closes.",
        "value_kind": "score",
    },
    "energy_enthusiasm": {
        "label": "Energy & pitch range",
        "category": "pitch_intonation",
        "category_title": "Pitch & intonation",
        "track": "style",
        "captures": "Dynamic variation — flat vs expressive — without grading personality.",
        "value_kind": "score",
    },
    "tonality": {
        "label": "Tonality",
        "category": "tone_timbre",
        "category_title": "Tone & timbre",
        "track": "style",
        "captures": "Warmth and approachability of delivery.",
        "value_kind": "score",
    },
    "trailing_volume_flag_rate": {
        "label": "Volume trailing off",
        "category": "volume_projection",
        "category_title": "Volume & projection",
        "track": "skill",
        "captures": "Confidence leak when volume drops at sentence or pitch end.",
        "value_kind": "rate",
    },
    "filler_words": {
        "label": "Filler words",
        "category": "articulation_clarity",
        "category_title": "Articulation & clarity",
        "track": "skill",
        "captures": "Um / like / you know rate — erodes perceived competence.",
        "value_kind": "score",
    },
    "filler_count_avg": {
        "label": "Fillers per call",
        "category": "articulation_clarity",
        "category_title": "Articulation & clarity",
        "track": "skill",
        "captures": "Average filler count per scored practice call.",
        "value_kind": "count",
    },
    "objection_handling": {
        "label": "Objection handling",
        "category": "emotional_tone",
        "category_title": "Emotional tone & affect",
        "track": "skill",
        "captures": "Responding to concern without rushing or dismissing.",
        "value_kind": "score",
    },
    "talk_listen": {
        "label": "Talk / listen balance",
        "category": "conversational_dynamics",
        "category_title": "Conversational dynamics",
        "track": "skill",
        "captures": "Yielding the floor and letting the prospect finish.",
        "value_kind": "score",
    },
    "interruption_flag_rate": {
        "label": "Interruptions",
        "category": "conversational_dynamics",
        "category_title": "Conversational dynamics",
        "track": "skill",
        "captures": "Talking over the other person — fixed universal threshold.",
        "value_kind": "rate",
    },
    "overall_vocal": {
        "label": "Overall vocal delivery",
        "category": "authenticity",
        "category_title": "Authenticity markers",
        "track": "style",
        "captures": "Composite delivery presence across scored audio practices.",
        "value_kind": "score",
    },
    "pacing": {
        "label": "Pacing control",
        "category": "pace_rhythm",
        "category_title": "Pace & rhythm",
        "track": "skill",
        "captures": "Rhythm consistency on scored practice conversations.",
        "value_kind": "score",
    },
}

_CATEGORY_ORDER = (
    "pace_rhythm",
    "pitch_intonation",
    "volume_projection",
    "tone_timbre",
    "articulation_clarity",
    "emotional_tone",
    "conversational_dynamics",
    "authenticity",
)


def _num(v: Any) -> Optional[float]:
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if f != f:  # NaN
        return None
    return f


def _avg(vals: list[float]) -> Optional[float]:
    if not vals:
        return None
    return round(sum(vals) / len(vals), 1)


def _status_for_score(score: Optional[float], *, track: str) -> Optional[str]:
    if score is None or track == "style":
        return None
    if score < 60:
        return "flag"
    if score < 80:
        return "watch"
    return "good"


def _status_for_rate(rate: Optional[float], *, bad_above: float) -> Optional[str]:
    if rate is None:
        return None
    if rate > bad_above:
        return "flag"
    if rate > bad_above * 0.5:
        return "watch"
    return "good"


def _push_sample(bucket: dict[str, list[float]], key: str, value: Optional[float]) -> None:
    if value is None:
        return
    bucket[key].append(float(value))


def build_voice_delivery_analytics(
    db: Session,
    *,
    organization_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
) -> VoiceDeliveryAnalytics:
    """Aggregate delivery skill/style signals for the org window."""
    activity_ts = func.coalesce(
        TrainingSession.completed_at,
        TrainingSession.started_at,
        TrainingSession.created_at,
    )

    score_rows = (
        db.query(
            TrainingSession.user_id,
            Profile.full_name,
            SessionScore.tonality_score,
            SessionScore.pacing_score,
            SessionScore.objection_handling_score,
            SessionScore.talk_listen_ratio,
            SessionScore.feedback,
            SessionReportCard.filler_word_count,
            SessionReportCard.talk_listen_ratio,
            TrainingSession.duration_seconds,
        )
        .join(SessionScore, SessionScore.session_id == TrainingSession.id)
        .join(Profile, Profile.id == TrainingSession.user_id)
        .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
        .filter(
            # training_sessions has no organization_id — scope via the rep's profile.
            Profile.organization_id == organization_id,
            activity_ts >= start_dt,
            activity_ts < end_dt,
            SessionScore.overall_score.isnot(None),
        )
        .all()
    )

    org_samples: dict[str, list[float]] = defaultdict(list)
    per_user_samples: dict[Any, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    names: dict[Any, Optional[str]] = {}
    sessions_with_audio = 0

    for (
        uid,
        full_name,
        tonality,
        pacing,
        objection,
        tlr_score,
        feedback,
        card_fillers,
        card_tlr,
        _duration_seconds,
    ) in score_rows:
        names[uid] = full_name
        _push_sample(org_samples, "tonality", _num(tonality))
        _push_sample(org_samples, "pacing", _num(pacing))
        _push_sample(org_samples, "objection_handling", _num(objection))
        tlr = _num(tlr_score) if tlr_score is not None else _num(card_tlr)
        # talk_listen_ratio is often 0–1; normalize to 0–100 score favoring ~0.4
        if tlr is not None:
            if tlr <= 1.5:
                tlr_score_100 = max(0.0, min(100.0, 100.0 - abs(tlr - 0.42) * 180.0))
            else:
                tlr_score_100 = max(0.0, min(100.0, tlr))
            _push_sample(org_samples, "talk_listen", tlr_score_100)
            _push_sample(per_user_samples[uid], "talk_listen", tlr_score_100)

        _push_sample(per_user_samples[uid], "tonality", _num(tonality))
        _push_sample(per_user_samples[uid], "pacing", _num(pacing))
        _push_sample(per_user_samples[uid], "objection_handling", _num(objection))

        metrics = feedback.get("metrics") if isinstance(feedback, dict) else None
        if not isinstance(metrics, dict):
            metrics = {}
        audio = metrics.get("audio") if isinstance(metrics.get("audio"), dict) else {}
        audio_scores = metrics.get("audio_scores")
        if not isinstance(audio_scores, dict):
            audio_scores = {}
        has_audio = bool(audio) or bool(audio_scores)
        if has_audio:
            sessions_with_audio += 1

        wpm = _num(audio.get("estimated_wpm"))
        if wpm is not None and wpm > 0:
            _push_sample(org_samples, "speech_rate_wpm", wpm)
            _push_sample(per_user_samples[uid], "speech_rate_wpm", wpm)

        fillers = _num(audio.get("filler_word_count"))
        if fillers is None:
            fillers = _num(card_fillers)
        if fillers is not None and fillers >= 0:
            _push_sample(org_samples, "filler_count_avg", fillers)
            _push_sample(per_user_samples[uid], "filler_count_avg", fillers)

        for key in _AUDIO_SCORE_KEYS:
            val = _num(audio_scores.get(key))
            if val is None:
                continue
            _push_sample(org_samples, key, val)
            _push_sample(per_user_samples[uid], key, val)

    # Skill events (Track A flags)
    event_rows = (
        db.query(
            SkillEvent.rep_id,
            SkillEvent.event_type,
            func.count(SkillEvent.id),
        )
        .filter(
            SkillEvent.organization_id == organization_id,
            SkillEvent.created_at >= start_dt,
            SkillEvent.created_at < end_dt,
            SkillEvent.event_type.in_(("filler_word", "interruption", "trailing_volume_on_close")),
        )
        .group_by(SkillEvent.rep_id, SkillEvent.event_type)
        .all()
    )
    event_counts: dict[str, int] = defaultdict(int)
    events_by_user: dict[Any, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for rep_id, event_type, cnt in event_rows:
        n = int(cnt or 0)
        event_counts[str(event_type)] += n
        events_by_user[rep_id][str(event_type)] += n
        if names.get(rep_id) is None:
            # ensure user appears even if only skill events exist
            names.setdefault(rep_id, None)

    scored_sessions = max(1, len(score_rows))
    interruption_rate = round((event_counts.get("interruption", 0) / scored_sessions) * 100.0, 1)
    trailing_rate = round(
        (event_counts.get("trailing_volume_on_close", 0) / scored_sessions) * 100.0, 1
    )
    _push_sample(org_samples, "interruption_flag_rate", interruption_rate)
    _push_sample(org_samples, "trailing_volume_flag_rate", trailing_rate)

    for uid, ev in events_by_user.items():
        user_sessions = max(1, sum(1 for row in score_rows if row[0] == uid))
        if ev.get("interruption"):
            _push_sample(
                per_user_samples[uid],
                "interruption_flag_rate",
                round((ev["interruption"] / user_sessions) * 100.0, 1),
            )
        if ev.get("trailing_volume_on_close"):
            _push_sample(
                per_user_samples[uid],
                "trailing_volume_flag_rate",
                round((ev["trailing_volume_on_close"] / user_sessions) * 100.0, 1),
            )

    categories = _build_categories(org_samples)
    skill_score = _composite_skill_score(org_samples, event_counts, scored_sessions)

    per_rep: list[VoiceDeliveryRepSlice] = []
    for uid, samples in per_user_samples.items():
        # also include users who only have events
        cats = _build_categories(samples)
        skills = [p for c in cats for p in c.params if p.track == "skill"]
        styles = [p for c in cats for p in c.params if p.track == "style"]
        audio_scores = {
            k: float(v) for k in _AUDIO_SCORE_KEYS if (v := _avg(samples.get(k, []))) is not None
        }
        per_rep.append(
            VoiceDeliveryRepSlice(
                user_id=str(uid),
                full_name=names.get(uid),
                skill_score=_composite_skill_score(
                    samples,
                    events_by_user.get(uid, {}),
                    max(1, sum(len(v) for v in samples.values()) // 4),
                ),
                skills=skills,
                styles=styles,
                audio_scores=audio_scores,
                categories=cats,
            )
        )
    # Users with only skill events
    for uid in events_by_user:
        if uid in per_user_samples:
            continue
        samples = per_user_samples[uid]  # empty
        cats = _build_categories(samples)
        per_rep.append(
            VoiceDeliveryRepSlice(
                user_id=str(uid),
                full_name=names.get(uid),
                skill_score=None,
                skills=[],
                styles=[],
                audio_scores={},
                categories=cats,
            )
        )

    per_rep.sort(
        key=lambda r: (
            0 if (r.skill_score is not None and r.skill_score < 70) else 1,
            r.skill_score if r.skill_score is not None else 999,
            (r.full_name or "").lower(),
        )
    )

    return VoiceDeliveryAnalytics(
        sessions_with_audio=sessions_with_audio,
        scored_sessions=len(score_rows),
        skill_score=skill_score,
        skill_event_counts=dict(event_counts),
        thresholds={
            "filler_per_minute": FILLER_PER_MINUTE,
            "interruption_limit": float(INTERRUPTION_LIMIT),
            "trailing_volume_floor": TRAILING_VOLUME_FLOOR,
        },
        categories=categories,
        per_rep=per_rep,
    )


def _composite_skill_score(
    samples: dict[str, list[float]],
    event_counts: dict[str, int],
    session_n: int,
) -> Optional[float]:
    parts: list[float] = []
    for key in (
        "speaking_pace",
        "pause_quality",
        "filler_words",
        "pacing",
        "objection_handling",
        "talk_listen",
    ):
        avg = _avg(samples.get(key, []))
        if avg is not None:
            parts.append(avg)
    if not parts and not event_counts:
        return None
    base = sum(parts) / len(parts) if parts else 100.0
    # Soft penalties from flag rates (already percentage of sessions)
    if samples.get("interruption_flag_rate"):
        rate = samples["interruption_flag_rate"][-1]
        if rate > 0:
            base -= min(20.0, rate * 0.4)
    if samples.get("trailing_volume_flag_rate"):
        rate = samples["trailing_volume_flag_rate"][-1]
        if rate > 0:
            base -= min(15.0, rate * 0.3)
    return round(max(0.0, min(100.0, base)), 1)


def _build_categories(samples: dict[str, list[float]]) -> list[VoiceDeliveryCategory]:
    by_cat: dict[str, list[VoiceDeliveryParam]] = defaultdict(list)
    titles: dict[str, str] = {}

    for key, meta in _PARAM_META.items():
        vals = samples.get(key, [])
        avg = _avg(vals)
        track = meta["track"]
        value_kind = meta["value_kind"]
        status: Optional[str] = None
        threshold: Optional[float] = None
        if value_kind == "score":
            status = _status_for_score(avg, track=track)
        elif key == "interruption_flag_rate":
            threshold = float(INTERRUPTION_LIMIT)
            status = _status_for_rate(avg, bad_above=25.0)
        elif key == "trailing_volume_flag_rate":
            threshold = TRAILING_VOLUME_FLOOR
            status = _status_for_rate(avg, bad_above=20.0)
        elif key == "filler_count_avg":
            threshold = FILLER_PER_MINUTE
            status = _status_for_score(
                None if avg is None else max(0.0, min(100.0, 100.0 - avg * 8.0)),
                track="skill",
            )

        # Skip empty params so UI stays honest (no dummy zeros).
        if avg is None and not vals:
            continue

        cat_id = meta["category"]
        titles[cat_id] = meta["category_title"]
        by_cat[cat_id].append(
            VoiceDeliveryParam(
                key=key,
                label=meta["label"],
                category=cat_id,
                track=track,  # type: ignore[arg-type]
                captures=meta["captures"],
                value=avg,
                value_kind=value_kind,  # type: ignore[arg-type]
                sample_count=len(vals),
                threshold=threshold,
                status=status,  # type: ignore[arg-type]
            )
        )

    out: list[VoiceDeliveryCategory] = []
    for cat_id in _CATEGORY_ORDER:
        params = by_cat.get(cat_id)
        if not params:
            continue
        out.append(
            VoiceDeliveryCategory(
                id=cat_id,
                title=titles.get(cat_id, cat_id),
                params=params,
            )
        )
    return out
