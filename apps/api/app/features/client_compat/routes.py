"""
Endpoints the Next.js app calls that are not yet backed by full product services.
Implements safe defaults so dashboards load without 404 spam and the skill radar renders from DB when possible.
"""

from __future__ import annotations

import json
import logging
import time
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Body, Depends, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import func

from app.database import get_db_session
from app.features.analytics.training_insight_ai import run_insight_coach
from app.features.auth.dev_auth import DEV_USER_ID, profile_for_user
from app.features.auth.routes import get_current_user
from app.features.client_compat import notification_feed as nf
from app.features.client_compat import user_data_export as user_export
from app.features.deal_feed.notifications import (
    FLOCK_ID_PREFIX,
    flock_dismiss,
    flock_mark_all_read,
    flock_mark_read,
)
from app.features.gamification.xp_ledger import coerce_user_uuid
from app.features.hatch_admin.analytics_range import AnalyticsWindow, resolve_analytics_window
from app.features.hatch_learning.data import HatchLearningData
from app.models import (
    HatchEnrollment,
    HatchModule,
    HatchModuleProgress,
    HatchQuizAttempt,
    Persona,
    Profile,
    SessionReportCard,
    SessionScore,
    TrainingSession,
)

router = APIRouter(prefix="/api", tags=["Client compatibility"])
logger = logging.getLogger(__name__)


def _uid(current_user) -> object:
    """UUID for ORM filters — string user_id misses UUID columns."""
    return coerce_user_uuid(current_user.id)


def _notification_profile(db, uid):
    return profile_for_user(db, uid)


AI_ASSISTANT_KEY = "ai_assistant"
PRIVACY_SETTINGS_KEY = "privacy"
_ALLOWED_OCEAN_PRESETS = frozenset({"friendly", "professional", "direct", "empathetic"})
_ALLOWED_RESPONSE_LENGTH = frozenset({"brief", "moderate", "elaborate"})
_ANALYTICS_CACHE_TTL_SECONDS = 90
_ANALYTICS_CACHE: Dict[str, tuple[float, Dict[str, Any]]] = {}


def _default_assistant_settings() -> Dict[str, Any]:
    return {
        "ocean_preset": "professional",
        "tts_speed": 1.0,
        "auto_start": False,
        "barge_in": True,
        "filler_words": True,
        "response_length": "moderate",
        "memory_enabled": True,
    }


def _normalize_assistant_settings(raw: Any) -> Dict[str, Any]:
    base = _default_assistant_settings()
    if not isinstance(raw, dict):
        return base
    out = {**base}
    for key in base:
        if key not in raw:
            continue
        val = raw[key]
        if key == "ocean_preset":
            if isinstance(val, str) and val in _ALLOWED_OCEAN_PRESETS:
                out[key] = val
        elif key == "response_length":
            if isinstance(val, str) and val in _ALLOWED_RESPONSE_LENGTH:
                out[key] = val
        elif key == "tts_speed":
            try:
                f = float(val)
                out[key] = round(max(0.75, min(1.5, f)), 2)
            except (TypeError, ValueError):
                pass
        elif key in ("auto_start", "barge_in", "filler_words", "memory_enabled"):
            out[key] = bool(val)
    return out


def _num(v: Any, default: float = 50.0) -> float:
    if v is None:
        return default
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def _score_label(score: float) -> str:
    if score >= 80:
        return "Strong"
    if score >= 65:
        return "Good"
    if score >= 50:
        return "Average"
    return "Needs work"


_SKILL_RADAR_KEYS = (
    "empathy",
    "confidence",
    "objection_handling",
    "clarity",
    "pacing",
    "active_listening",
    "closing",
    "rapport",
)

_SKILL_TIP_COPY: Dict[str, str] = {
    "empathy": "Mirror the buyer's concern in one sentence before you pivot to your pitch.",
    "confidence": "Lead with a crisp value statement, then pause — let silence do the work.",
    "objection_handling": "Acknowledge the objection, ask one clarifying question, then respond with proof.",
    "clarity": "Shorten answers to two sentences max; check understanding before moving on.",
    "pacing": "Slow down on key points and leave a beat after questions so the buyer can respond.",
    "active_listening": "Paraphrase what you heard before offering your next point.",
    "closing": "Ask for a concrete next step with a specific date or time.",
    "rapport": "Open with a genuine personal connection before diving into business.",
}


def _skill_snapshot_from_avgs(
    ton: float,
    pac: float,
    obj: float,
    tlr: float,
    ovr: float,
    n: int,
) -> Dict[str, Any]:
    return {
        "empathy": int(max(0, min(100, ton * 0.95))),
        "confidence": int(max(0, min(100, ovr * 0.98))),
        "objection_handling": int(max(0, min(100, obj))),
        "clarity": int(max(0, min(100, ton * 0.85 + pac * 0.15))),
        "pacing": int(max(0, min(100, pac))),
        "active_listening": int(max(0, min(100, tlr))),
        "closing": int(max(0, min(100, ovr * 0.92 + obj * 0.08))),
        "rapport": int(max(0, min(100, ton * 0.90 + ovr * 0.10))),
        "calls_analyzed": int(n or 0),
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }


def _analytics_window(
    range_days: int = Query(30, ge=1, le=3650),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
) -> AnalyticsWindow:
    return resolve_analytics_window(range_days, start_date, end_date)


def _window_until_exclusive(window: AnalyticsWindow) -> datetime:
    return datetime.combine(
        window.end + timedelta(days=1),
        datetime.min.time(),
        tzinfo=timezone.utc,
    )


def _range_cache_suffix(window: AnalyticsWindow) -> str:
    return f"{window.start.isoformat()}:{window.end.isoformat()}"


def _query_skill_score_avgs(
    db,
    user_id: str,
    *,
    since: Optional[datetime] = None,
    until: Optional[datetime] = None,
):
    q = (
        db.query(
            func.avg(SessionScore.tonality_score),
            func.avg(SessionScore.pacing_score),
            func.avg(SessionScore.objection_handling_score),
            func.avg(SessionScore.talk_listen_ratio),
            func.avg(SessionScore.overall_score),
            func.count(SessionScore.id),
        )
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .filter(TrainingSession.user_id == user_id)
        .filter(SessionScore.overall_score.isnot(None))
    )
    if since is not None:
        q = q.filter(
            func.coalesce(
                TrainingSession.completed_at,
                TrainingSession.started_at,
                TrainingSession.created_at,
            )
            >= since
        )
    if until is not None:
        q = q.filter(
            func.coalesce(
                TrainingSession.completed_at,
                TrainingSession.started_at,
                TrainingSession.created_at,
            )
            < until
        )
    return q.first()


def _query_skill_score_history(
    db,
    user_id: str,
    *,
    since: Optional[datetime] = None,
    until: Optional[datetime] = None,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    activity_ts = func.coalesce(
        TrainingSession.completed_at,
        TrainingSession.started_at,
        TrainingSession.created_at,
    )
    q = (
        db.query(
            SessionScore.tonality_score,
            SessionScore.pacing_score,
            SessionScore.objection_handling_score,
            SessionScore.talk_listen_ratio,
            SessionScore.overall_score,
            activity_ts.label("activity_at"),
        )
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .filter(
            TrainingSession.user_id == user_id,
            SessionScore.overall_score.isnot(None),
        )
    )
    if since is not None:
        q = q.filter(activity_ts >= since)
    if until is not None:
        q = q.filter(activity_ts < until)
    rows = q.order_by(activity_ts.asc()).all()
    if len(rows) > limit:
        rows = rows[-limit:]
    out: List[Dict[str, Any]] = []
    for i, (ton, pac, obj, tlr, ovr, at) in enumerate(rows, start=1):
        snap = _skill_snapshot_from_avgs(_num(ton), _num(pac), _num(obj), _num(tlr), _num(ovr), i)
        if at is not None:
            snap["computed_at"] = at.isoformat()
        out.append(snap)
    return out


def _row_to_skill_snapshot(row) -> Optional[Dict[str, Any]]:
    if not row or not row[5] or int(row[5] or 0) == 0:
        return None
    ton, pac, obj, tlr, ovr, n = row
    return _skill_snapshot_from_avgs(
        _num(ton), _num(pac), _num(obj), _num(tlr), _num(ovr), int(n or 0)
    )


def _build_skill_tips(
    current: Dict[str, Any],
    previous: Optional[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    ranked = sorted(
        ((k, int(current.get(k) or 0)) for k in _SKILL_RADAR_KEYS),
        key=lambda item: item[1],
    )
    tips: List[Dict[str, Any]] = []
    for key, score in ranked[:3]:
        label = key.replace("_", " ").title()
        prev_score = int(previous.get(key) or 0) if previous else None
        delta = round(score - prev_score, 1) if prev_score is not None else None
        tips.append(
            {
                "skill": key,
                "label": label,
                "score": score,
                "tip": _SKILL_TIP_COPY.get(
                    key, f"Drill {label.lower()} in your next practice session."
                ),
                "delta": delta,
            }
        )
    return tips


def _normalize_disc_letter(raw: Optional[str]) -> Optional[str]:
    """Normalize persona.disc_type to a single DISC letter D/I/S/C."""
    if raw is None or not str(raw).strip():
        return None
    c = str(raw).strip().upper()[:1]
    return c if c in frozenset({"D", "I", "S", "C"}) else None


# Display names aligned with predefined scenario personas (sales buyer styles).
_DISC_BUCKET_NAME = {
    "D": "D — Dominant",
    "I": "I — Influential",
    "S": "S — Steady",
    "C": "C — Conscientious",
}


def _severity_for_score(score: float) -> str:
    if score < 50:
        return "hot"
    if score < 70:
        return "warm"
    return "cold"


def _as_detail_list(raw: Any) -> List[Any]:
    if isinstance(raw, list):
        return raw
    if isinstance(raw, dict):
        nested = raw.get("details")
        if isinstance(nested, list):
            return nested
        if isinstance(nested, dict):
            return list(nested.values())
        if "total_raised" in raw or "total_overcome" in raw:
            return []
        return list(raw.values())
    return []


def _buyer_objection_text(item: Any) -> str:
    if isinstance(item, str):
        return item.strip()
    if not isinstance(item, dict):
        return ""
    return str(
        item.get("objection")
        or item.get("quote")
        or item.get("buyer_line")
        or item.get("text")
        or ""
    ).strip()


def _buyer_objection_outcome(item: Any) -> str:
    if not isinstance(item, dict):
        return "unscored"
    raw = item.get("outcome") or item.get("status")
    if isinstance(raw, str) and raw.strip():
        key = raw.strip().lower()
        if key in {"handled", "overcome", "won"}:
            return "handled"
        if key in {"partly", "partial", "partially"}:
            return "partly"
        if key in {"missed", "failed"}:
            return "missed"
        if key in {"unscored", "not_scored", "unknown", "not scored"}:
            return "unscored"
    if "overcome" not in item and "handled" not in item:
        return "unscored"
    flag = item.get("overcome") if "overcome" in item else item.get("handled")
    if flag is True:
        return "handled"
    if flag is False:
        response = str(item.get("rep_response") or item.get("response") or "").strip()
        better = str(item.get("better_response") or "").strip()
        if response and better:
            return "partly"
        return "missed"
    return "unscored"


def build_objection_log(rows: List[Any], *, limit: int = 8) -> Dict[str, Any]:
    """Buyer-raised objections only. Never coaching, improvements, or next steps."""
    events: List[Dict[str, Any]] = []
    counts: Counter[str] = Counter()
    score_samples: Dict[str, List[float]] = defaultdict(list)

    for feedback, overall, session_id, activity_at, metadata in rows:
        fb = feedback if isinstance(feedback, dict) else {}
        meta = metadata if isinstance(metadata, dict) else {}
        metrics = fb.get("metrics") if isinstance(fb.get("metrics"), dict) else {}
        audio = metrics.get("audio") if isinstance(metrics.get("audio"), dict) else {}
        audio_scores = (
            metrics.get("audio_scores") if isinstance(metrics.get("audio_scores"), dict) else {}
        )
        has_audio = bool(audio) or bool(audio_scores)
        scenario = next(
            (
                str(meta.get(key)).strip()
                for key in ("scenario_title", "title", "module_title", "persona_name")
                if meta.get(key) and str(meta.get(key)).strip()
            ),
            "Practice call",
        )
        occurred = (
            activity_at.isoformat() if hasattr(activity_at, "isoformat") and activity_at else None
        )
        for item in _as_detail_list(fb.get("objections")):
            text = _buyer_objection_text(item)
            if not text:
                continue
            start_seconds = None
            if isinstance(item, dict):
                raw_t = item.get("start_seconds", item.get("timestamp", item.get("t")))
                if isinstance(raw_t, (int, float)) and raw_t >= 0:
                    start_seconds = int(raw_t)
            events.append(
                {
                    "text": text[:220],
                    "status": _buyer_objection_outcome(item),
                    "response": (
                        str(item.get("rep_response") or item.get("response") or "").strip()[:280]
                        or None
                        if isinstance(item, dict)
                        else None
                    ),
                    "scenario": scenario[:120],
                    "occurred_at": occurred,
                    "session_id": str(session_id) if session_id else None,
                    "start_seconds": start_seconds,
                    "has_audio": has_audio,
                }
            )
            counts[text] += 1
            if overall is not None:
                try:
                    score_samples[text].append(float(overall))
                except (TypeError, ValueError):
                    pass

    grouped: List[Dict[str, Any]] = []
    index: Dict[str, int] = {}
    for event in events:
        key = " ".join(event["text"].lower().split())
        if key in index:
            grouped[index[key]]["count"] += 1
            continue
        index[key] = len(grouped)
        grouped.append({**event, "count": 1})
    log = grouped[:limit]
    handled = sum(1 for item in log if item["status"] == "handled")
    objections = []
    for text, freq in counts.most_common(8):
        samples = score_samples.get(text, [])
        avg = (sum(samples) / len(samples)) if samples else 65.0
        objections.append(
            {
                "text": text,
                "severity": _severity_for_score(avg),
                "frequency": int(freq),
            }
        )
    return {
        "objections": objections,
        "log": log,
        "raised": len(log),
        "handled": handled,
    }


def _analytics_cache_get(key: str) -> Optional[Dict[str, Any]]:
    item = _ANALYTICS_CACHE.get(key)
    if not item:
        return None
    ts, payload = item
    if (time.time() - ts) > _ANALYTICS_CACHE_TTL_SECONDS:
        _ANALYTICS_CACHE.pop(key, None)
        return None
    return payload


def _analytics_cache_set(key: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    _ANALYTICS_CACHE[key] = (time.time(), payload)
    return payload


class NotificationPreferencesPatchPayload(BaseModel):
    preferences: Dict[str, Any] = Field(default_factory=dict)


@router.get("/notifications/unread-count")
def notifications_unread_count(current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    try:
        with get_db_session() as db:
            profile = profile_for_user(db, uid)
            if nf.maybe_compact_pushed_items(profile):
                nf.invalidate_notification_feed_cache(uid)
            count = nf.unread_count_for_badge(db, uid, profile)
            return {"count": count}
    except Exception:
        logger.warning("unread-count failed; returning 0", exc_info=True)
        nf.invalidate_notification_feed_cache(uid)
        return {"count": 0}


@router.get("/notifications")
def notifications_list(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    filter: str = Query("all"),
    current_user=Depends(get_current_user),
):
    uid = nf._as_uuid(current_user.id)
    with get_db_session() as db:
        profile = profile_for_user(db, uid)
        if nf.maybe_compact_pushed_items(profile):
            db.commit()
            nf.invalidate_notification_feed_cache(uid)
        raw = nf.build_notifications_cached(db, uid, profile)
        raw = nf.filter_notifications_for_profile(raw, profile)
        all_sorted = sorted(raw, key=lambda x: x.get("created_at") or "", reverse=True)
        filtered = nf.sort_and_filter(all_sorted, filter)
        total = len(filtered)
        start = (page - 1) * limit
        page_items = filtered[start : start + limit]
        counts = nf.compute_tab_counts(all_sorted)
        unread = nf.count_unread(all_sorted)
        summary = nf.get_inbox_summary(db, uid, profile)
        return {
            "notifications": page_items,
            "total": total,
            "unread_count": unread,
            "has_more": start + limit < total,
            "counts": counts,
            "summary": summary,
        }


@router.post("/notifications/{notification_id}/read")
def notification_mark_read(notification_id: str, current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    with get_db_session() as db:
        if flock_mark_read(db, uid, notification_id):
            db.commit()
            return {"ok": True}
        # Custom Teams / app_notifications rows use UUID ids.
        try:
            from uuid import UUID as _UUID

            from app.features.teams import notifications as team_notif

            if team_notif.mark_read(db, uid, _UUID(str(notification_id))):
                db.commit()
                nf.invalidate_notification_feed_cache(uid)
                return {"ok": True}
        except (ValueError, TypeError):
            pass
        except Exception:
            pass
        profile = _notification_profile(db, uid)
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
        read_ids = list(inbox.get("read_ids") or [])
        if notification_id not in read_ids:
            read_ids.append(notification_id)
        inbox = {**inbox, "read_ids": read_ids}
        profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}
        db.commit()
    nf.invalidate_notification_feed_cache(uid)
    return {"ok": True}


@router.delete("/notifications/{notification_id}")
def notification_delete(notification_id: str, current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    with get_db_session() as db:
        if flock_dismiss(db, uid, notification_id):
            db.commit()
            return {"ok": True}
        profile = _notification_profile(db, uid)
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
        dismissed = list(inbox.get("dismissed_ids") or [])
        if notification_id not in dismissed:
            dismissed.append(notification_id)
        inbox = {**inbox, "dismissed_ids": dismissed}
        profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}
        db.commit()
    nf.invalidate_notification_feed_cache(uid)
    return {"ok": True}


@router.post("/notifications/read-all")
def notifications_read_all(current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    with get_db_session() as db:
        profile = _notification_profile(db, uid)
        raw = nf.build_notifications_cached(db, uid, profile)
        ids = [
            str(n["id"])
            for n in raw
            if n.get("id") and not str(n["id"]).startswith(FLOCK_ID_PREFIX)
        ]
        try:
            from app.features.teams import notifications as team_notif

            team_notif.mark_all_read(db, uid)
        except Exception:
            pass
        flock_mark_all_read(db, uid)
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
        read_ids = list(inbox.get("read_ids") or [])
        read_set = set(read_ids)
        for i in ids:
            read_set.add(i)
        inbox = {**inbox, "read_ids": list(read_set)}
        profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}
        db.commit()
    nf.invalidate_notification_feed_cache(uid)
    return {"ok": True}


@router.get("/notifications/preferences")
def notifications_preferences_get(current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    with get_db_session() as db:
        profile = profile_for_user(db, uid)
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        prefs = od.get(nf.PREFS_KEY)
        return {"preferences": prefs if isinstance(prefs, dict) else {}}


@router.patch("/notifications/preferences")
def notifications_preferences_patch(
    payload: Optional[NotificationPreferencesPatchPayload] = Body(None),
    current_user=Depends(get_current_user),
):
    uid = nf._as_uuid(current_user.id)
    updates = payload.preferences if payload and isinstance(payload.preferences, dict) else {}
    with get_db_session() as db:
        profile = _notification_profile(db, uid)
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        existing_prefs = od.get(nf.PREFS_KEY)
        if not isinstance(existing_prefs, dict):
            existing_prefs = {}
        merged = {**existing_prefs}
        for key, value in updates.items():
            if isinstance(value, dict) and isinstance(merged.get(key), dict):
                merged[key] = {**merged.get(key, {}), **value}
            else:
                merged[key] = value
        profile.onboarding_data = {**od, nf.PREFS_KEY: merged}
        db.commit()
        return {"ok": True, "preferences": merged}


@router.get("/settings/assistant")
def settings_assistant_get(current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            return {"assistant": _default_assistant_settings()}
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        raw = od.get(AI_ASSISTANT_KEY)
        return {"assistant": _normalize_assistant_settings(raw)}


@router.patch("/settings/assistant")
def settings_assistant_patch(
    payload: Optional[Dict[str, Any]] = Body(None),
    current_user=Depends(get_current_user),
):
    uid = nf._as_uuid(current_user.id)
    patch = payload if isinstance(payload, dict) else {}
    allowed = set(_default_assistant_settings().keys())
    filtered = {k: v for k, v in patch.items() if k in allowed}
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            profile = Profile(id=uid)
            db.add(profile)
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        existing = _normalize_assistant_settings(od.get(AI_ASSISTANT_KEY))
        merged = _normalize_assistant_settings({**existing, **filtered})
        profile.onboarding_data = {**od, AI_ASSISTANT_KEY: merged}
        db.commit()
        return {"ok": True, "assistant": merged}


def _default_privacy_settings() -> Dict[str, Any]:
    return {"store_transcripts": True, "share_analytics": True}


def _normalize_privacy_settings(raw: Any) -> Dict[str, Any]:
    base = _default_privacy_settings()
    if not isinstance(raw, dict):
        return base
    out = {**base}
    if "store_transcripts" in raw:
        out["store_transcripts"] = bool(raw["store_transcripts"])
    if "share_analytics" in raw:
        out["share_analytics"] = bool(raw["share_analytics"])
    return out


@router.get("/settings/privacy")
def settings_privacy_get(current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            return {"privacy": _default_privacy_settings()}
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        return {"privacy": _normalize_privacy_settings(od.get(PRIVACY_SETTINGS_KEY))}


@router.patch("/settings/privacy")
def settings_privacy_patch(
    payload: Optional[Dict[str, Any]] = Body(None),
    current_user=Depends(get_current_user),
):
    uid = nf._as_uuid(current_user.id)
    patch = payload if isinstance(payload, dict) else {}
    allowed = {"store_transcripts", "share_analytics"}
    filtered = {k: v for k, v in patch.items() if k in allowed}
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            profile = Profile(id=uid)
            db.add(profile)
        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        existing = _normalize_privacy_settings(od.get(PRIVACY_SETTINGS_KEY))
        merged = _normalize_privacy_settings({**existing, **filtered})
        profile.onboarding_data = {**od, PRIVACY_SETTINGS_KEY: merged}
        db.commit()
        return {"ok": True, "privacy": merged}


@router.post("/settings/export-data")
def settings_export_data(current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    with get_db_session() as db:
        bundle = user_export.build_user_data_export(db, uid)
    bundle["_export_meta"] = {
        "format": "salesnest-user-export",
        "version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user_id": str(uid),
    }
    body = json.dumps(bundle, ensure_ascii=False, indent=2).encode("utf-8")
    safe_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"salesnest-data-export-{safe_date}.json"
    return Response(
        content=body,
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.delete("/settings/history")
def settings_delete_history(current_user=Depends(get_current_user)):
    uid = nf._as_uuid(current_user.id)
    deleted = 0
    with get_db_session() as db:
        rows = db.query(TrainingSession).filter(TrainingSession.user_id == uid).all()
        deleted = len(rows)
        for row in rows:
            db.delete(row)
    return {"ok": True, "deleted_sessions": deleted}


@router.get("/confidence/me")
def confidence_me(current_user=Depends(get_current_user)):
    return {
        "overall_ccs": None,
        "price_defense": 0,
        "value_clarity": 0,
        "objection_conf": 0,
        "momentum_close": 0,
        "competitor_conf": 0,
        "session_count": 0,
        "trend": None,
        "message": "Complete your first practice call to unlock your score.",
    }


@router.get("/nba/me/pending")
def nba_me_pending(current_user=Depends(get_current_user)):
    return None


@router.post("/nba/sessions/{session_id}/generate")
def nba_generate_session(session_id: str, current_user=Depends(get_current_user)):
    return {
        "id": "stub",
        "action_type": "general_practice",
        "action_label": "Keep practicing",
        "action_url": "/training",
        "reason": "Complete another session to unlock personalized next steps.",
        "urgency": "low",
    }


@router.post("/nba/{nba_id}/complete")
def nba_complete(nba_id: str, current_user=Depends(get_current_user)):
    return {"ok": True}


@router.post("/nba/{nba_id}/dismiss")
def nba_dismiss(nba_id: str, current_user=Depends(get_current_user)):
    return {"ok": True}


@router.get("/meetings")
def meetings_list(
    status: Optional[str] = None,
    current_user=Depends(get_current_user),
):
    return []


def _daily_challenge_stub() -> Dict[str, Any]:
    tomorrow = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    ) + timedelta(days=1)
    return {
        "challenge": {
            "id": "daily-stub",
            "title": "Daily practice",
            "scenario_brief": "Run a short voice practice to build streak and XP.",
            "difficulty": 2,
            "xp_reward": 50,
            "bonus_xp_top3": 25,
            "attempts_count": 0,
            "user_attempt": None,
        },
        "resets_at": tomorrow.isoformat(),
        "leaderboard": [],
        "my_rank": None,
        "my_score": None,
        "my_xp": None,
        "total_participants": 0,
        "peers_above": [],
        "learn_tip": "Open with rapport, then clarify the prospect's priorities before pitching.",
    }


@router.get("/daily-challenge/today")
def daily_challenge_today(current_user=Depends(get_current_user)):
    st = _daily_challenge_stub()["challenge"]
    return {
        "id": st["id"],
        "title": st["title"],
        "scenario_brief": st["scenario_brief"],
        "xp_reward": st["xp_reward"],
        "bonus_xp_top3": st["bonus_xp_top3"],
        "user_attempt": None,
    }


@router.get("/daily-challenge/current")
async def daily_challenge_current(current_user=Depends(get_current_user)):
    return await daily_challenge_today(current_user=current_user)


@router.get("/daily-challenge/dashboard")
def daily_challenge_dashboard(current_user=Depends(get_current_user)):
    return _daily_challenge_stub()


@router.get("/daily-challenge/leaderboard")
def daily_challenge_leaderboard(current_user=Depends(get_current_user)):
    return []


@router.post("/daily-challenge/submit")
def daily_challenge_submit(current_user=Depends(get_current_user)):
    return {"ok": True, "recorded": False}


@router.get("/analytics/skill-radar")
def analytics_skill_radar(
    current_user=Depends(get_current_user),
    window: AnalyticsWindow = Depends(_analytics_window),
):
    uid = _uid(current_user)
    until = _window_until_exclusive(window)

    with get_db_session() as db:
        current_row = _query_skill_score_avgs(db, uid, since=window.start_dt, until=until)
        prev_row = _query_skill_score_avgs(
            db, uid, since=window.prior_start_dt, until=window.start_dt
        )
        history = _query_skill_score_history(db, uid, since=window.start_dt, until=until)

    current = _row_to_skill_snapshot(current_row)
    if not current:
        return {"current": None, "previous": None, "history": [], "tips": []}

    previous = _row_to_skill_snapshot(prev_row)
    tips = _build_skill_tips(current, previous)

    return {"current": current, "previous": previous, "history": history, "tips": tips}


_VOICE_SCORE_KEYS = (
    "vocal_confidence",
    "energy_enthusiasm",
    "speaking_pace",
    "filler_words",
    "pause_quality",
    "overall_vocal",
)


def _aggregate_call_profile(
    db,
    user_id: str,
    window: Optional[AnalyticsWindow] = None,
) -> Dict[str, Any]:
    since = window.start_dt if window else None
    until = _window_until_exclusive(window) if window else None
    row = _query_skill_score_avgs(db, user_id, since=since, until=until)
    calls_analyzed = int(row[5] or 0) if row else 0

    dimensions: Optional[Dict[str, int]] = None
    if row and calls_analyzed > 0:
        ton, pac, obj, tlr, _ovr, _n = row
        dimensions = {
            "tonality": int(max(0, min(100, round(_num(ton))))),
            "pacing": int(max(0, min(100, round(_num(pac))))),
            "objection_handling": int(max(0, min(100, round(_num(obj))))),
            "talk_listen_ratio": int(max(0, min(100, round(_num(tlr))))),
        }

    activity_ts = func.coalesce(
        TrainingSession.completed_at,
        TrainingSession.started_at,
        TrainingSession.created_at,
    )
    feedback_q = (
        db.query(
            TrainingSession.id,
            activity_ts.label("activity_at"),
            TrainingSession.duration_seconds,
            TrainingSession.session_metadata,
            SessionScore.overall_score,
            SessionScore.tonality_score,
            SessionScore.pacing_score,
            SessionScore.objection_handling_score,
            SessionScore.talk_listen_ratio,
            SessionScore.feedback,
            SessionScore.strengths,
            SessionScore.improvements,
        )
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .filter(
            TrainingSession.user_id == user_id,
            SessionScore.overall_score.isnot(None),
        )
    )
    if window is not None:
        feedback_q = feedback_q.filter(activity_ts >= window.start_dt)
        feedback_q = feedback_q.filter(activity_ts < until)
    feedback_rows = feedback_q.order_by(activity_ts.desc()).limit(200).all()

    wpm_samples: List[float] = []
    filler_samples: List[float] = []
    score_samples: Dict[str, List[float]] = {k: [] for k in _VOICE_SCORE_KEYS}
    strength_counter: Counter[str] = Counter()
    improvement_counter: Counter[str] = Counter()
    sessions_with_audio = 0
    voice_sessions: List[Dict[str, Any]] = []

    for (
        session_id,
        activity_at,
        duration_seconds,
        session_metadata,
        overall_score,
        tonality_score,
        pacing_score,
        objection_handling_score,
        talk_listen_ratio,
        feedback,
        strengths,
        improvements,
    ) in feedback_rows:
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
        wpm = audio.get("estimated_wpm")
        if isinstance(wpm, (int, float)) and float(wpm) > 0:
            wpm_samples.append(float(wpm))
        fillers = audio.get("filler_word_count")
        if isinstance(fillers, (int, float)) and float(fillers) >= 0:
            filler_samples.append(float(fillers))
        for item in list(audio.get("vocal_strengths") or []) + list(strengths or []):
            text = str(item or "").strip()
            if text:
                strength_counter[text[:160]] += 1
        for item in list(audio.get("vocal_improvements") or []) + list(improvements or []):
            text = str(item or "").strip()
            if text:
                improvement_counter[text[:160]] += 1
        for key in _VOICE_SCORE_KEYS:
            val = audio_scores.get(key)
            if isinstance(val, (int, float)):
                score_samples[key].append(float(val))

        raw_next = feedback.get("next_steps") if isinstance(feedback, dict) else None
        next_steps = [
            str(item).strip()[:160]
            for item in (raw_next if isinstance(raw_next, list) else [])
            if str(item or "").strip()
        ][:3]
        better_lines: list[str] = []
        coaching_rows = metrics.get("user_turn_coaching")
        if isinstance(coaching_rows, list):
            for row in coaching_rows:
                if not isinstance(row, dict):
                    continue
                better = str(row.get("better_approach") or row.get("coaching") or "").strip()
                if better:
                    better_lines.append(better[:220])
                if len(better_lines) >= 3:
                    break

        meta = session_metadata if isinstance(session_metadata, dict) else {}
        title = next(
            (
                str(meta.get(key)).strip()
                for key in ("scenario_title", "title", "module_title", "persona_name")
                if meta.get(key) and str(meta.get(key)).strip()
            ),
            "Practice call",
        )
        voice_sessions.append(
            {
                "id": str(session_id),
                "title": title[:120],
                "completed_at": activity_at.isoformat() if activity_at else None,
                "duration_seconds": int(duration_seconds or 0),
                "overall_score": int(round(_num(overall_score))),
                "dimensions": {
                    "tonality": int(round(_num(tonality_score))),
                    "pacing": int(round(_num(pacing_score))),
                    "objection_handling": int(round(_num(objection_handling_score))),
                    "talk_listen_ratio": int(round(_num(talk_listen_ratio))),
                },
                "has_audio": has_audio,
                "wpm": (
                    int(round(float(wpm))) if isinstance(wpm, (int, float)) and wpm > 0 else None
                ),
                "filler_count": (
                    int(round(float(fillers)))
                    if isinstance(fillers, (int, float)) and fillers >= 0
                    else None
                ),
                "scores": {
                    key: int(round(float(value)))
                    for key, value in audio_scores.items()
                    if key in _VOICE_SCORE_KEYS and isinstance(value, (int, float))
                },
                "strengths": [str(item)[:160] for item in list(strengths or [])[:3]],
                "improvements": [str(item)[:160] for item in list(improvements or [])[:3]],
                "next_steps": next_steps,
                "better_lines": better_lines,
            }
        )

    voice: Optional[Dict[str, Any]] = None
    avg_scores = {
        key: int(round(sum(vals) / len(vals))) for key, vals in score_samples.items() if vals
    }
    if sessions_with_audio > 0:
        voice = {
            "sessions_with_audio": sessions_with_audio,
            "avg_wpm": int(round(sum(wpm_samples) / len(wpm_samples))) if wpm_samples else None,
            "avg_filler_count": (
                round(sum(filler_samples) / len(filler_samples), 1) if filler_samples else None
            ),
            "scores": avg_scores,
            "top_strengths": [t for t, _ in strength_counter.most_common(3)],
            "top_improvements": [t for t, _ in improvement_counter.most_common(3)],
        }

    return {
        "calls_analyzed": calls_analyzed,
        "dimensions": dimensions,
        "voice": voice,
        "sessions": voice_sessions,
    }


@router.get("/analytics/call-profile")
def analytics_call_profile(
    current_user=Depends(get_current_user),
    window: AnalyticsWindow = Depends(_analytics_window),
):
    """Aggregated call dimensions + voice metrics from stored session scores (no LLM)."""
    uid = _uid(current_user)
    cache_key = f"call-profile:v4:{uid}:{_range_cache_suffix(window)}"
    cached = _analytics_cache_get(cache_key)
    if cached is not None:
        return cached
    with get_db_session() as db:
        payload = _aggregate_call_profile(db, uid, window=window)
    return _analytics_cache_set(cache_key, payload)


def _module_id_key(value: Any) -> str:
    return str(value or "").strip().lower().replace("-", "")


def _record_best_voice(voice_by_module: Dict[str, float], module_id: Any, score: Any) -> None:
    key = _module_id_key(module_id)
    if not key:
        return
    try:
        val = float(score)
    except (TypeError, ValueError):
        return
    prev = voice_by_module.get(key)
    if prev is None or val > prev:
        voice_by_module[key] = val


def _collect_module_voice_scores(rows: List[Any]) -> Dict[str, float]:
    """Best hatch_module_assessment / capstone score per module from SessionScore or SessionReportCard."""
    voice_by_module: Dict[str, float] = {}
    for row in rows:
        meta = row[0] if row else None
        session_score = row[1] if len(row) > 1 else None
        report_score = row[2] if len(row) > 2 else None
        if not isinstance(meta, dict):
            continue
        if meta.get("mode") not in {"hatch_module_assessment", "hatch_capstone"}:
            continue
        mid = meta.get("module_id")
        chosen = None
        for candidate in (session_score, report_score):
            if candidate is None:
                continue
            try:
                val = float(candidate)
            except (TypeError, ValueError):
                continue
            if chosen is None or val > chosen:
                chosen = val
        if chosen is None:
            continue
        _record_best_voice(voice_by_module, mid, chosen)
    return voice_by_module


def _merge_session_voice(modules: List[Dict[str, Any]], voice_by_module: Dict[str, float]) -> None:
    for module in modules:
        ts_voice = voice_by_module.get(_module_id_key(module.get("id")))
        if ts_voice is None:
            continue
        breakdown = module.setdefault("breakdown", {})
        current = breakdown.get("voice_score")
        if current is not None and float(current) > 0 and float(current) >= ts_voice:
            continue
        breakdown["voice_score"] = int(round(ts_voice))
        components = [
            v
            for v in (
                breakdown.get("quiz_score"),
                breakdown.get("activity_score"),
                breakdown.get("voice_score"),
            )
            if isinstance(v, (int, float))
        ]
        if components:
            module["score"] = max(0, min(100, int(round(sum(components) / len(components)))))


# CHANGED: now returns breakdown { quiz_score, activity_score, voice_score } per module.
# Also pulls voice_score from hatch_module_assessment TrainingSession scores when the
# HatchModuleProgress columns are all null (which happens when only the voice assessment
# path was used — the most common case for Hatch onboarding modules).
@router.get("/analytics/module-scores")
def analytics_module_scores(
    current_user=Depends(get_current_user),
    enrollment_id: Optional[str] = Query(None),
):
    uid = _uid(current_user)
    scoped_enrollment_id = None
    if enrollment_id:
        try:
            scoped_enrollment_id = UUID(str(enrollment_id).strip())
        except ValueError:
            scoped_enrollment_id = None

    # Course analytics must describe one enrollment. Pass enrollment_id when the
    # learner has more than one assigned course.
    with get_db_session() as db:
        learning_data = HatchLearningData(db)
        enrollment = learning_data.resolve_enrollment(
            str(uid),
            enrollment_id=scoped_enrollment_id,
            allow_ambiguous_primary=True,
        )
        if not enrollment:
            return {
                "modules": [],
                "enrollment_id": None,
                "course_id": None,
                "course_title": None,
                "completed_modules": 0,
                "total_modules": 0,
                "progress_percent": 0.0,
            }

        learning_data.refresh_stale_completion(enrollment)
        catalog_rows = [
            (module.id, module.title, module.order_index)
            for module in learning_data.get_course_modules(enrollment.course_id)
        ]
        catalog_module_ids = [row[0] for row in catalog_rows]
        enrollment_id = enrollment.id
        course_id = enrollment.course_id
        course_title = enrollment.course.title if enrollment.course else ""

        # Step 1: Load progress and score snapshots for this enrollment only.
        quiz_block_ids_by_module: Dict[str, List[str]] = {}
        for module in learning_data.get_course_modules(enrollment.course_id):
            quiz_block_ids_by_module[str(module.id)] = [
                str(block.id)
                for block in (module.content_blocks or [])
                if (getattr(block, "block_type", None) or "")
                in {"quiz", "inline_quiz", "knowledge_check", "checkpoint_mcq"}
            ]

        module_progress_rows = (
            db.query(
                HatchModule.title,
                HatchModule.order_index,
                HatchModuleProgress.module_id,
                HatchModuleProgress.assessment_quiz_score,
                HatchModuleProgress.milestone_call_score,
                HatchModuleProgress.module_practice,
                HatchModuleProgress.status,
                HatchModuleProgress.content_blocks_completed,
                HatchModuleProgress.id,
            )
            .join(HatchModule, HatchModule.id == HatchModuleProgress.module_id)
            .filter(
                HatchModuleProgress.enrollment_id == enrollment_id,
                HatchModuleProgress.module_id.in_(catalog_module_ids),
            )
            .all()
        )
        progress_ids = [row[-1] for row in module_progress_rows]
        attempt_best_by_progress: Dict[str, float] = {}
        if progress_ids:
            for progress_id, score in (
                db.query(HatchQuizAttempt.module_progress_id, HatchQuizAttempt.score)
                .filter(
                    HatchQuizAttempt.module_progress_id.in_(progress_ids),
                    HatchQuizAttempt.score.isnot(None),
                )
                .all()
            ):
                if score is None:
                    continue
                key = str(progress_id)
                val = float(score)
                if key not in attempt_best_by_progress or val > attempt_best_by_progress[key]:
                    attempt_best_by_progress[key] = val

    quiz_done_by_module: Dict[str, bool] = {}
    quiz_attempt_by_module: Dict[str, float] = {}
    for row in module_progress_rows:
        module_id = row[2]
        module_practice = row[5]
        completed_blocks = row[7]
        progress_pk = row[8]
        mid = str(module_id)
        completed_ids = {str(x) for x in (completed_blocks or [])}
        quiz_ids = quiz_block_ids_by_module.get(mid) or []
        finished_extra: List[str] = []
        if isinstance(module_practice, dict):
            finished_extra = [str(x) for x in (module_practice.get("quiz_blocks_finished") or [])]
        done_ids = completed_ids.union(finished_extra)
        quiz_done_by_module[mid] = bool(quiz_ids) and all(qid in done_ids for qid in quiz_ids)
        att = attempt_best_by_progress.get(str(progress_pk))
        if att is not None:
            quiz_attempt_by_module[mid] = att

    # Step 2: Load voice assessment scores from training_sessions metadata.
    # hatch_module_assessment sessions store module_id in metadata and get scored
    # via POST /api/scoring/sessions/{id}/score — these are the primary scores
    # for most Hatch modules and are NOT stored in HatchModuleProgress columns.
    with get_db_session() as db:
        voice_rows = (
            db.query(
                TrainingSession.session_metadata,
                SessionScore.overall_score,
                SessionReportCard.overall_score,
            )
            .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
            .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
            .filter(TrainingSession.user_id == uid)
            .all()
        )

    voice_by_module = _collect_module_voice_scores(voice_rows)

    modules: List[Dict[str, Any]] = []
    for (
        title,
        _order_idx,
        module_id,
        assessment_score,
        milestone_score,
        module_practice,
        status,
        _completed_blocks,
        _progress_pk,
    ) in module_progress_rows:
        if not title:
            continue
        if status not in {"in_progress", "completed", "not_started"}:
            continue

        mcq_score: Optional[float] = None
        activity_score: Optional[float] = None
        voice_score: Optional[float] = None

        # Read from module_practice JSON (arena / apply-what-you-learned flow)
        if isinstance(module_practice, dict):
            raw_mcq = module_practice.get("mcq_avg_score")
            raw_activity = module_practice.get("activity_avg_score")
            raw_voice = module_practice.get("voice_avg_score")
            if isinstance(raw_mcq, (int, float)):
                mcq_score = float(raw_mcq)
            if isinstance(raw_activity, (int, float)):
                activity_score = float(raw_activity)
            if isinstance(raw_voice, (int, float)) and float(raw_voice) > 0:
                voice_score = float(raw_voice)

        # Backfill from dedicated progress columns
        if mcq_score is None and assessment_score is not None:
            mcq_score = float(assessment_score)
        if voice_score is None and milestone_score is not None:
            voice_score = float(milestone_score)

        # Backfill voice_score from hatch_module_assessment session scores
        # This is the primary score source for most Hatch modules.
        if module_id is not None:
            ts_voice = voice_by_module.get(_module_id_key(module_id))
            if ts_voice is not None and (voice_score is None or ts_voice > voice_score):
                voice_score = ts_voice

        components = [
            v for v in (mcq_score, activity_score, voice_score) if isinstance(v, (int, float))
        ]

        # Also check inline_quiz_avg_score from module_practice as a quiz source
        if mcq_score is None and isinstance(module_practice, dict):
            raw_inline = module_practice.get("inline_quiz_avg_score")
            if isinstance(raw_inline, (int, float)):
                mcq_score = float(raw_inline)
                components = [
                    v
                    for v in (mcq_score, activity_score, voice_score)
                    if isinstance(v, (int, float))
                ]

        if not components:
            # Completion is not an assessment score. Keep the score empty so analytics
            # never presents a completed content module as a fabricated 100/100.
            if status == "completed":
                modules.append(
                    {
                        "id": str(module_id),
                        "label": str(title),
                        "score": None,
                        "breakdown": {
                            "quiz_score": None,
                            "activity_score": None,
                            "voice_score": None,
                        },
                        "status": status,
                        "_order": int(_order_idx or 0),
                    }
                )
            elif status in {"in_progress", "not_started"}:
                modules.append(
                    {
                        "id": str(module_id),
                        "label": str(title),
                        "score": None,
                        "breakdown": {
                            "quiz_score": None,
                            "activity_score": None,
                            "voice_score": None,
                        },
                        "status": status,
                        "_order": int(_order_idx or 0),
                    }
                )
            continue
        module_perf = int(round(sum(components) / len(components)))

        modules.append(
            {
                "id": str(module_id),
                "label": str(title),
                "score": max(0, min(100, module_perf)),
                "breakdown": {
                    "quiz_score": int(round(mcq_score)) if mcq_score is not None else None,
                    "activity_score": (
                        int(round(activity_score)) if activity_score is not None else None
                    ),
                    "voice_score": int(round(voice_score)) if voice_score is not None else None,
                },
                "status": status,
                "_order": int(_order_idx or 0),
            }
        )

    listed_module_ids = {str(m["id"]) for m in modules}
    for module_id, title, order_idx in catalog_rows:
        label = str(title or "").strip()
        if not label or str(module_id) in listed_module_ids:
            continue
        listed_module_ids.add(str(module_id))
        modules.append(
            {
                "id": str(module_id),
                "label": label,
                "score": None,
                "breakdown": {
                    "quiz_score": None,
                    "activity_score": None,
                    "voice_score": None,
                },
                "status": "not_started",
                "_order": int(order_idx or 0),
            }
        )

    _merge_session_voice(modules, voice_by_module)
    for m in modules:
        mid = str(m.get("id") or "")
        breakdown = m.setdefault("breakdown", {})
        if breakdown.get("quiz_score") is None and mid in quiz_attempt_by_module:
            breakdown["quiz_score"] = int(round(quiz_attempt_by_module[mid]))
        m["quiz_done"] = (
            bool(quiz_done_by_module.get(mid))
            or breakdown.get("quiz_score") is not None
            or m.get("status") == "completed"
        )
    modules.sort(key=lambda x: (x["_order"], x["label"]))
    for m in modules:
        m.pop("_order", None)

    completed_modules = sum(1 for module in modules if module["status"] == "completed")
    total_modules = len(modules)
    progress_percent = round(completed_modules / total_modules * 100, 1) if total_modules else 0.0
    return {
        "modules": modules,
        "enrollment_id": str(enrollment_id),
        "course_id": str(course_id),
        "course_title": course_title,
        "completed_modules": completed_modules,
        "total_modules": total_modules,
        "progress_percent": progress_percent,
    }


@router.get("/analytics/persona-compatibility")
def analytics_persona_compatibility(
    current_user=Depends(get_current_user),
    window: AnalyticsWindow = Depends(_analytics_window),
):
    """
    Average scored-call performance grouped by buyer DISC (D/I/S/C) from the linked
    Persona row — catalog / predefined scenarios (and other flows) attach a persona
    with disc_type rather than labeling by fictional prospect names here.
    """
    uid = _uid(current_user)
    until = _window_until_exclusive(window)
    with get_db_session() as db:
        rows = (
            db.query(SessionScore.overall_score, Persona.disc_type)
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .outerjoin(Persona, Persona.id == TrainingSession.persona_id)
            .filter(TrainingSession.user_id == uid)
            .filter(
                func.coalesce(
                    TrainingSession.completed_at,
                    TrainingSession.started_at,
                    TrainingSession.created_at,
                )
                >= window.start_dt
            )
            .filter(
                func.coalesce(
                    TrainingSession.completed_at,
                    TrainingSession.started_at,
                    TrainingSession.created_at,
                )
                < until
            )
            .all()
        )

    buckets: Dict[str, List[float]] = defaultdict(list)
    for overall, disc_type in rows:
        if overall is None:
            continue
        letter = _normalize_disc_letter(disc_type)
        if letter is None:
            continue
        buckets[letter].append(float(overall))

    personas: List[Dict[str, Any]] = []
    for letter, scores in buckets.items():
        if not scores:
            continue
        avg = round(sum(scores) / len(scores), 1)
        personas.append(
            {
                "name": _DISC_BUCKET_NAME[letter],
                "disc": letter,
                "score": avg,
                "label": _score_label(avg),
                "session_count": len(scores),
            }
        )
    personas.sort(key=lambda x: x["score"], reverse=True)
    return {"personas": personas[:8]}


@router.get("/analytics/friction-objections")
def analytics_friction_objections(
    current_user=Depends(get_current_user),
    window: AnalyticsWindow = Depends(_analytics_window),
):
    uid = _uid(current_user)
    until = _window_until_exclusive(window)
    activity_ts = func.coalesce(
        TrainingSession.completed_at,
        TrainingSession.started_at,
        TrainingSession.created_at,
    )

    with get_db_session() as db:
        rows = (
            db.query(
                SessionScore.feedback,
                SessionScore.overall_score,
                TrainingSession.id,
                activity_ts,
                TrainingSession.session_metadata,
            )
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .filter(
                TrainingSession.user_id == uid,
                activity_ts >= window.start_dt,
                activity_ts < until,
            )
            .order_by(activity_ts.desc())
            .all()
        )
    return build_objection_log(rows)


@router.get("/analytics/golden-patterns")
def analytics_golden_patterns(
    current_user=Depends(get_current_user),
    window: AnalyticsWindow = Depends(_analytics_window),
):
    uid = _uid(current_user)
    until = _window_until_exclusive(window)
    activity_ts = func.coalesce(
        TrainingSession.completed_at,
        TrainingSession.started_at,
        TrainingSession.created_at,
    )
    with get_db_session() as db:
        rows = (
            db.query(SessionScore.strengths, SessionScore.overall_score)
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .filter(
                TrainingSession.user_id == uid,
                SessionScore.overall_score.isnot(None),
                activity_ts >= window.start_dt,
                activity_ts < until,
            )
            .all()
        )

    counts: Counter[str] = Counter()
    score_samples: Dict[str, List[float]] = defaultdict(list)

    for strengths, overall in rows:
        strength_list = strengths if isinstance(strengths, list) else []
        for s in strength_list:
            text = str(s or "").strip()
            if not text or len(text) < 4:
                continue
            label = text[:120]
            counts[label] += 1
            if overall is not None:
                try:
                    score_samples[label].append(float(overall))
                except (TypeError, ValueError):
                    pass

    patterns = []
    for title, freq in counts.most_common(3):
        samples = score_samples.get(title, [])
        avg_score = int(round(sum(samples) / len(samples))) if samples else 0
        avg_note = f" Average score in these sessions: {avg_score}." if avg_score else ""
        patterns.append(
            {
                "title": title,
                "body": f"Demonstrated in {freq} scored session{'s' if freq != 1 else ''}.{avg_note} Keep compounding this in tougher scenarios.",
                "badge": "Signature strength" if freq >= 3 else "Emerging strength",
            }
        )
    return {"patterns": patterns}


class InsightAiRequest(BaseModel):
    kind: Literal["style_fit", "weak_spots", "strengths"]


@router.post("/analytics/insight-ai")
async def analytics_insight_ai(
    body: InsightAiRequest,
    current_user=Depends(get_current_user),
):
    """
    OpenAI JSON readout for analytics insight modals (style fit, weak spots, strengths).
    Same underlying aggregates as the GET analytics endpoints; cached ~30m per user/kind.
    """
    uid = _uid(current_user)
    try:
        return await run_insight_coach(str(uid), body.kind)
    except Exception:
        logger.exception("analytics_insight_ai failed kind=%s", body.kind)
        return {
            "headline": "Coach readout",
            "summary": "We couldn’t finish this insight just now. Close and open the panel again in a moment.",
            "bullets": [],
            "weak_themes": [],
            "strength_themes": [],
            "used_llm": False,
            "error": "llm_failed",
            "cached": False,
        }


@router.get("/analytics/total-training-time")
def analytics_total_training_time(
    current_user=Depends(get_current_user),
    window: AnalyticsWindow = Depends(_analytics_window),
):
    uid = _uid(current_user)
    until = _window_until_exclusive(window)
    with get_db_session() as db:
        total_seconds = (
            db.query(func.coalesce(func.sum(TrainingSession.duration_seconds), 0))
            .filter(
                TrainingSession.user_id == uid,
                TrainingSession.completed_at.isnot(None),
                TrainingSession.completed_at >= window.start_dt,
                TrainingSession.completed_at < until,
            )
            .scalar()
        )
    total_minutes = int(round((total_seconds or 0) / 60))
    return {"total_minutes": max(total_minutes, 0)}


def _utc_calendar_date(value: datetime) -> date:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).date()


@router.get("/analytics/consistency-heatmap")
def analytics_consistency_heatmap(
    current_user=Depends(get_current_user),
    window: AnalyticsWindow = Depends(_analytics_window),
):
    """
    Practice-day heatmap aligned with sidebar streak_current:
    trained days = scored training XP days ∪ Hatch course progress days,
    with session volume used for color intensity when available.
    """
    uid = _uid(current_user)
    # v4: same trained-day definition as gamification streak (not sessions-only).
    cache_key = f"consistency-heatmap:v4:{uid}:{_range_cache_suffix(window)}"
    cached = _analytics_cache_get(cache_key)
    if cached is not None:
        return cached

    from app.features.gamification.engine import trained_dates_for_user

    until = _window_until_exclusive(window)
    with get_db_session() as db:
        trained_dates = trained_dates_for_user(db, uid)
        rows = (
            db.query(
                TrainingSession.completed_at,
                TrainingSession.started_at,
                TrainingSession.created_at,
                TrainingSession.status,
            )
            .filter(
                TrainingSession.user_id == uid,
                TrainingSession.status.in_(("completed", "abandoned")),
            )
            .all()
        )

    session_counts: Dict[str, int] = defaultdict(int)
    for completed_at, started_at, created_at, _status in rows:
        event_at = completed_at or started_at or created_at
        if event_at is None:
            continue
        if event_at.tzinfo is None:
            event_at = event_at.replace(tzinfo=timezone.utc)
        if event_at < window.start_dt or event_at >= until:
            continue
        session_counts[_utc_calendar_date(event_at).isoformat()] += 1

    cells: List[int] = []
    dates: List[str] = []
    cur = window.start
    while cur <= window.end:
        day_key = cur.isoformat()
        dates.append(day_key)
        sessions = session_counts.get(day_key, 0)
        # A trained day with no completed session still lights the map (course progress).
        if sessions <= 0 and cur in trained_dates:
            sessions = 1
        cells.append(min(sessions, 4))
        cur += timedelta(days=1)

    return _analytics_cache_set(cache_key, {"dates": dates, "counts": cells})


@router.get("/analytics/growth-timeline")
def analytics_growth_timeline(current_user=Depends(get_current_user)):
    uid = _uid(current_user)
    cache_key = f"growth-timeline:{uid}"
    cached = _analytics_cache_get(cache_key)
    if cached is not None:
        return cached

    with get_db_session() as db:
        rows = (
            db.query(TrainingSession.completed_at, SessionScore.overall_score)
            .join(SessionScore, SessionScore.session_id == TrainingSession.id)
            .filter(
                TrainingSession.user_id == uid,
                TrainingSession.completed_at.isnot(None),
                SessionScore.overall_score.isnot(None),
            )
            .order_by(TrainingSession.completed_at.asc())
            .all()
        )

    points = []
    for i, (completed_at, overall_score) in enumerate(rows):
        if completed_at is None or overall_score is None:
            continue
        points.append(
            {
                "session": f"#{i + 1}",
                "score": int(round(float(overall_score))),
                "date": completed_at.date().isoformat(),
            }
        )

    return _analytics_cache_set(cache_key, {"points": points})


@router.get("/meeting-status-check")
def meeting_status_check(current_user=Depends(get_current_user)):
    return {"status": "ok", "meetings": []}


# ── Module Assignment ──────────────────────────────────────────────────────────

ASSIGNMENTS_KEY = "module_assignments"


class ModuleAssignPayload(BaseModel):
    rep_ids: List[str] = Field(default_factory=list)
    module_title: str = Field(default="")
    module_id: str = Field(default="")


def _inject_assignment_notification(
    db: Any,
    rep_profile: Any,
    module_title: str,
    module_id: str,
    assigner_name: str,
    assigned_at: datetime,
) -> None:
    """Write a course-assignment notification entry into the rep's profile inbox."""
    from hatch.notifications.rep_inbox import notify_rep_course_enrolled

    course_name = (module_title or "your course").strip() or "your course"
    notify_rep_course_enrolled(
        db,
        rep_profile=rep_profile,
        course_id=module_id,
        course_name=course_name,
    )


@router.patch("/modules/{module_id}/assign")
def assign_module(
    module_id: str,
    payload: ModuleAssignPayload,
    current_user=Depends(get_current_user),
):
    """Assign a module to one or more reps and push a notification to each rep's inbox."""
    assigner_uid = str(current_user.id)
    rep_ids = [str(r) for r in (payload.rep_ids or []) if str(r).strip()]
    now = datetime.now(timezone.utc)

    with get_db_session() as db:
        assigner = db.query(Profile).filter(Profile.id == assigner_uid).first()
        assigner_name = (assigner.full_name if assigner else None) or "Your manager"

        # Record assignment on assigner's org settings for history
        if assigner and assigner.organization_id:
            org_profile = (
                db.query(Profile)
                .filter(
                    Profile.organization_id == assigner.organization_id,
                    Profile.role.in_(["admin"]),
                )
                .first()
            )
            _ = org_profile  # future: persist to a dedicated table

        # Inject notification for each assigned rep
        notified = 0
        for rid in rep_ids[:50]:
            rep = db.query(Profile).filter(Profile.id == rid).first()
            if not rep:
                continue
            _inject_assignment_notification(
                db,
                rep,
                module_title=payload.module_title or "Course",
                module_id=module_id,
                assigner_name=assigner_name,
                assigned_at=now,
            )
            notified += 1

        db.commit()

    return {
        "ok": True,
        "module_id": module_id,
        "assigned_count": notified,
        "rep_ids": rep_ids,
    }
