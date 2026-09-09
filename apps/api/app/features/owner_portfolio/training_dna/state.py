"""Persist Training & Company DNA owner actions on group.org settings."""

from __future__ import annotations

from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models.organizations import Organization

from .algorithms import utcnow
from .types import SETTINGS_KEY


def _blank_state() -> dict[str, Any]:
    return {
        "restored_versions": {},  # dna_item_id → version_id
        "dismissed_gaps": [],
        "audit_log": [],
    }


def load_state(group: Organization) -> dict[str, Any]:
    settings = group.settings if isinstance(group.settings, dict) else {}
    raw = settings.get(SETTINGS_KEY)
    if not isinstance(raw, dict):
        return _blank_state()
    return {
        "restored_versions": (
            dict(raw.get("restored_versions") or {})
            if isinstance(raw.get("restored_versions"), dict)
            else {}
        ),
        "dismissed_gaps": (
            list(raw.get("dismissed_gaps") or [])
            if isinstance(raw.get("dismissed_gaps"), list)
            else []
        ),
        "audit_log": (
            list(raw.get("audit_log") or [])
            if isinstance(raw.get("audit_log"), list)
            else []
        ),
    }


def save_state(db: Session, group: Organization, state: dict[str, Any]) -> None:
    settings = dict(group.settings) if isinstance(group.settings, dict) else {}
    audit = list(state.get("audit_log") or [])[-500:]
    settings[SETTINGS_KEY] = {
        "restored_versions": dict(state.get("restored_versions") or {}),
        "dismissed_gaps": list(state.get("dismissed_gaps") or [])[-200:],
        "audit_log": audit,
    }
    group.settings = settings
    flag_modified(group, "settings")
    db.add(group)
    db.flush()


def append_audit(
    state: dict[str, Any],
    *,
    owner_id: UUID,
    kind: str,
    action: str,
    target_id: str,
    payload: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    log = list(state.get("audit_log") or [])
    event = {
        "id": str(uuid4()),
        "at": utcnow().isoformat(),
        "owner_id": str(owner_id),
        "kind": kind,
        "action": action,
        "target_id": target_id,
        "payload": payload or {},
    }
    log.append(event)
    state["audit_log"] = log
    return event


def record_restore(
    state: dict[str, Any],
    *,
    dna_item_id: str,
    version_id: str,
) -> None:
    restored = dict(state.get("restored_versions") or {})
    restored[dna_item_id] = version_id
    state["restored_versions"] = restored
