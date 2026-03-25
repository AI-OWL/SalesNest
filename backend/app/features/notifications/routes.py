"""
Notifications API — inbox + preferences in Profile.onboarding_data.sn_app.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.database import get_db
from app.features.auth import AuthContext, get_auth_context
from app.models import Profile

router = APIRouter()

SN_APP_KEY = "sn_app"


def _sn_app(profile: Profile) -> Dict[str, Any]:
    od = profile.onboarding_data or {}
    raw = od.get(SN_APP_KEY)
    return dict(raw) if isinstance(raw, dict) else {}


def _default_prefs() -> Dict[str, Any]:
    keys = [
        "call_completed",
        "call_score_ready",
        "perfect_call",
        "badge_earned",
        "streak_reminder",
        "streak_at_risk",
        "streak_milestone",
        "leaderboard_rank_change",
        "weekly_leaderboard",
        "team_member_joined",
        "invite_accepted",
        "teammate_milestone",
        "research_complete",
        "bulk_research_done",
        "persona_created",
        "product_updates",
        "security_alerts",
        "billing_notifications",
    ]
    prefs: Dict[str, Any] = {"mute_all": False, "frequency": "realtime"}
    for k in keys:
        prefs[k] = {"push": True, "email": True}
    prefs["security_alerts"] = {"push": True, "email": True}
    return prefs


def _merge_prefs(current: Dict[str, Any], patch: Dict[str, Any]) -> Dict[str, Any]:
    out = {**_default_prefs(), **current}
    for k, v in patch.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = {**out[k], **v}
        else:
            out[k] = v
    return out


def _notif_list(profile: Profile) -> List[Dict[str, Any]]:
    raw = _sn_app(profile).get("notifications")
    if not isinstance(raw, list):
        return []
    return list(raw)


def _persist_sn(profile: Profile, inner: Dict[str, Any]) -> None:
    od = dict(profile.onboarding_data or {})
    od[SN_APP_KEY] = inner
    profile.onboarding_data = od
    flag_modified(profile, "onboarding_data")


@router.get("/unread-count")
async def unread_count(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        return {"count": 0}
    items = _notif_list(p)
    n = sum(1 for x in items if not x.get("is_read"))
    return {"count": n}


def _filter_items(items: List[Dict[str, Any]], flt: str) -> List[Dict[str, Any]]:
    if flt == "all":
        return items
    if flt == "unread":
        return [x for x in items if not x.get("is_read")]
    if flt == "achievements":
        return [x for x in items if x.get("type") in ("achievement", "badge", "points")]
    if flt == "streak":
        return [
            x
            for x in items
            if x.get("type") in ("streak", "streak_risk", "streak_milestone")
        ]
    if flt == "team":
        return [x for x in items if x.get("type") in ("team", "invite_accepted")]
    if flt == "system":
        return [x for x in items if x.get("type") in ("system", "security", "update")]
    return items


@router.get("")
async def list_notifications(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=50),
    filter: str = Query("all"),
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        return {
            "notifications": [],
            "total": 0,
            "unread_count": 0,
            "has_more": False,
        }
    items = sorted(
        _notif_list(p),
        key=lambda x: x.get("created_at") or "",
        reverse=True,
    )
    filtered = _filter_items(items, filter)
    total = len(filtered)
    unread_count = sum(1 for x in items if not x.get("is_read"))
    start = (page - 1) * limit
    chunk = filtered[start : start + limit]
    return {
        "notifications": chunk,
        "total": total,
        "unread_count": unread_count,
        "has_more": start + limit < total,
    }


@router.post("/{notification_id}/read")
async def mark_read(
    notification_id: str,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        return {"ok": True}
    items = _notif_list(p)
    changed = False
    now = datetime.now(timezone.utc).isoformat()
    for x in items:
        if x.get("id") == notification_id and not x.get("is_read"):
            x["is_read"] = True
            x["read_at"] = now
            changed = True
    if changed:
        inner = _sn_app(p)
        inner["notifications"] = items[-200:]
        _persist_sn(p, inner)
        db.commit()
    return {"ok": True}


@router.post("/read-all")
async def mark_all_read(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        return {"ok": True}
    items = _notif_list(p)
    now = datetime.now(timezone.utc).isoformat()
    for x in items:
        if not x.get("is_read"):
            x["is_read"] = True
            x["read_at"] = now
    inner = _sn_app(p)
    inner["notifications"] = items[-200:]
    _persist_sn(p, inner)
    db.commit()
    return {"ok": True}


@router.delete("/{notification_id}")
async def delete_notification(
    notification_id: str,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        return {"ok": True}
    items = [x for x in _notif_list(p) if x.get("id") != notification_id]
    inner = _sn_app(p)
    inner["notifications"] = items[-200:]
    _persist_sn(p, inner)
    db.commit()
    return {"ok": True}


class PreferencesPatch(BaseModel):
    preferences: Dict[str, Any] = Field(default_factory=dict)


@router.get("/preferences")
async def get_preferences(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        return {"preferences": _default_prefs()}
    sn = _sn_app(p)
    stored = sn.get("notification_prefs") or {}
    return {"preferences": _merge_prefs(stored if isinstance(stored, dict) else {}, {})}


@router.patch("/preferences")
async def patch_preferences(
    body: PreferencesPatch,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    p = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not p:
        return {"preferences": _default_prefs()}
    sn = _sn_app(p)
    stored = sn.get("notification_prefs") or {}
    if not isinstance(stored, dict):
        stored = {}
    merged = _merge_prefs(stored, body.preferences)
    sn["notification_prefs"] = merged
    _persist_sn(p, sn)
    db.commit()
    return {"preferences": merged}


def push_notification(
    db: Session,
    user_id: uuid.UUID,
    *,
    notif_type: str,
    title: str,
    body: Optional[str] = None,
    action_url: Optional[str] = None,
    action_label: Optional[str] = None,
) -> None:
    """Append one notification (used by other features)."""
    p = db.query(Profile).filter(Profile.id == user_id).first()
    if not p:
        return
    items = _notif_list(p)
    nid = str(uuid.uuid4())
    items.append(
        {
            "id": nid,
            "type": notif_type,
            "title": title,
            "body": body,
            "action_url": action_url,
            "action_label": action_label,
            "is_read": False,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    inner = _sn_app(p)
    inner["notifications"] = items[-200:]
    _persist_sn(p, inner)
    db.commit()
