"""Persist Settings & Admin owner configuration on group.org settings."""

from __future__ import annotations

from typing import Any, Optional
from uuid import uuid4

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models.organizations import Organization

from .algorithms import utcnow
from .types import DEFAULT_TRIGGER_FREQUENCY, SETTINGS_KEY, DigestFrequency, TriggerCategory


def _default_triggers() -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for cat in TriggerCategory:
        out.append(
            {
                "trigger_category": cat.value,
                "enabled": True,
                "channels": {"email": True, "in_app": True, "sms": False},
                "frequency": DEFAULT_TRIGGER_FREQUENCY.get(cat.value),
            }
        )
    return out


def _blank_state() -> dict[str, Any]:
    return {
        "suspended_user_ids": [],
        "user_overrides": {},  # user_id → {role, assigned_store_ids, phone, activity_log}
        "pending_invites": [],  # leftover JSON invites; new invites use team_invitations
        "store_overrides": {},  # store_id → {status, region_id, franchise_tags, archived_at, address}
        "regions": [],  # [{id, name}]
        "notifications": {
            "triggers": _default_triggers(),
            "global": {
                "digest_frequency": DigestFrequency.WEEKLY.value,
                "quiet_hours": {
                    "start": "21:00",
                    "end": "07:00",
                    "exempt_high_severity": True,
                },
                "master_mute_until": None,
                "phone_number": None,
                "timezone": None,
            },
            "delivery": {},
        },
        "integrations": {},  # id → override fields / disconnected flag
        "audit_log": [],
    }


def load_state(group: Organization) -> dict[str, Any]:
    settings = group.settings if isinstance(group.settings, dict) else {}
    raw = settings.get(SETTINGS_KEY)
    blank = _blank_state()
    if not isinstance(raw, dict):
        return blank

    notif = raw.get("notifications") if isinstance(raw.get("notifications"), dict) else {}
    global_settings = (
        notif.get("global")
        if isinstance(notif.get("global"), dict)
        else blank["notifications"]["global"]
    )
    triggers = notif.get("triggers") if isinstance(notif.get("triggers"), list) else None
    if not triggers:
        triggers = blank["notifications"]["triggers"]

    return {
        "suspended_user_ids": (
            list(raw.get("suspended_user_ids") or [])
            if isinstance(raw.get("suspended_user_ids"), list)
            else []
        ),
        "user_overrides": (
            dict(raw.get("user_overrides") or {})
            if isinstance(raw.get("user_overrides"), dict)
            else {}
        ),
        "pending_invites": (
            list(raw.get("pending_invites") or [])
            if isinstance(raw.get("pending_invites"), list)
            else []
        ),
        "store_overrides": (
            dict(raw.get("store_overrides") or {})
            if isinstance(raw.get("store_overrides"), dict)
            else {}
        ),
        "regions": list(raw.get("regions") or []) if isinstance(raw.get("regions"), list) else [],
        "notifications": {
            "triggers": triggers,
            "global": {
                "digest_frequency": global_settings.get(
                    "digest_frequency", DigestFrequency.WEEKLY.value
                ),
                "quiet_hours": dict(
                    global_settings.get("quiet_hours")
                    or blank["notifications"]["global"]["quiet_hours"]
                ),
                "master_mute_until": global_settings.get("master_mute_until"),
                "phone_number": global_settings.get("phone_number"),
                "timezone": global_settings.get("timezone"),
            },
            "delivery": (
                dict(notif.get("delivery") or {})
                if isinstance(notif.get("delivery"), dict)
                else {}
            ),
        },
        "integrations": (
            dict(raw.get("integrations") or {}) if isinstance(raw.get("integrations"), dict) else {}
        ),
        "audit_log": (
            list(raw.get("audit_log") or []) if isinstance(raw.get("audit_log"), list) else []
        ),
    }


def save_state(db: Session, group: Organization, state: dict[str, Any]) -> None:
    settings = dict(group.settings) if isinstance(group.settings, dict) else {}
    settings[SETTINGS_KEY] = {
        "suspended_user_ids": list(state.get("suspended_user_ids") or [])[-500:],
        "user_overrides": dict(state.get("user_overrides") or {}),
        "pending_invites": list(state.get("pending_invites") or [])[-200:],
        "store_overrides": dict(state.get("store_overrides") or {}),
        "regions": list(state.get("regions") or []),
        "notifications": dict(state.get("notifications") or _blank_state()["notifications"]),
        "integrations": dict(state.get("integrations") or {}),
        "audit_log": list(state.get("audit_log") or [])[-500:],
    }
    group.settings = settings
    flag_modified(group, "settings")
    db.add(group)
    db.flush()


def append_audit(
    state: dict[str, Any],
    *,
    action: str,
    detail: str,
    actor: str = "Owner",
) -> None:
    log = list(state.get("audit_log") or [])
    log.append(
        {
            "id": str(uuid4()),
            "timestamp": utcnow().isoformat(),
            "action": action,
            "detail": detail,
            "actor": actor,
        }
    )
    state["audit_log"] = log[-500:]


def ensure_regions_from_units(state: dict[str, Any], units: list[Any]) -> list[dict[str, Any]]:
    """Seed region list from unit location_region when none configured yet."""
    regions = list(state.get("regions") or [])
    if regions:
        return regions
    seen: dict[str, str] = {}
    for u in units:
        name = (getattr(u, "location_region", None) or "").strip()
        if not name:
            continue
        key = name.lower()
        if key in seen:
            continue
        rid = str(uuid4())
        seen[key] = rid
        regions.append({"id": rid, "name": name})
    state["regions"] = regions
    return regions


def region_id_for_name(regions: list[dict[str, Any]], name: Optional[str]) -> Optional[str]:
    if not name:
        return None
    needle = name.strip().lower()
    for r in regions:
        if str(r.get("name") or "").strip().lower() == needle:
            return str(r["id"])
    return None
