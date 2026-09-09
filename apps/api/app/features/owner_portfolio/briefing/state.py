"""Persist Agent Briefing owner decisions on group.org settings (immutable audit log)."""

from __future__ import annotations

from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models.organizations import Organization

from .algorithms import parse_iso, utcnow
from .types import SETTINGS_KEY


def _blank_state() -> dict[str, Any]:
    return {
        "entries": {},
        "actions": {},
        "audit_log": [],
        "history": [],  # immutable AlertHistoryRecord snapshots once closed/acted
    }


def load_state(group: Organization) -> dict[str, Any]:
    settings = group.settings if isinstance(group.settings, dict) else {}
    raw = settings.get(SETTINGS_KEY)
    if not isinstance(raw, dict):
        return _blank_state()
    return {
        "entries": dict(raw.get("entries") or {}) if isinstance(raw.get("entries"), dict) else {},
        "actions": dict(raw.get("actions") or {}) if isinstance(raw.get("actions"), dict) else {},
        "audit_log": (
            list(raw.get("audit_log") or []) if isinstance(raw.get("audit_log"), list) else []
        ),
        "history": list(raw.get("history") or []) if isinstance(raw.get("history"), list) else [],
    }


def save_state(db: Session, group: Organization, state: dict[str, Any]) -> None:
    settings = dict(group.settings) if isinstance(group.settings, dict) else {}
    # Cap audit log / history growth
    audit = list(state.get("audit_log") or [])[-500:]
    history = list(state.get("history") or [])[-400:]
    settings[SETTINGS_KEY] = {
        "entries": dict(state.get("entries") or {}),
        "actions": dict(state.get("actions") or {}),
        "audit_log": audit,
        "history": history,
    }
    group.settings = settings
    flag_modified(group, "settings")
    db.add(group)
    db.flush()


def entry_state(state: dict[str, Any], entry_id: str) -> dict[str, Any]:
    rows = state.get("entries") or {}
    row = rows.get(entry_id)
    return dict(row) if isinstance(row, dict) else {}


def action_state(state: dict[str, Any], action_id: str) -> dict[str, Any]:
    rows = state.get("actions") or {}
    row = rows.get(action_id)
    return dict(row) if isinstance(row, dict) else {}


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


def upsert_entry_state(
    state: dict[str, Any],
    entry_id: str,
    patch: dict[str, Any],
) -> dict[str, Any]:
    entries = dict(state.get("entries") or {})
    cur = dict(entries.get(entry_id) or {}) if isinstance(entries.get(entry_id), dict) else {}
    cur.update(patch)
    entries[entry_id] = cur
    state["entries"] = entries
    return cur


def upsert_action_state(
    state: dict[str, Any],
    action_id: str,
    patch: dict[str, Any],
) -> dict[str, Any]:
    actions = dict(state.get("actions") or {})
    cur = dict(actions.get(action_id) or {}) if isinstance(actions.get(action_id), dict) else {}
    cur.update(patch)
    actions[action_id] = cur
    state["actions"] = actions
    return cur


def append_history_record(state: dict[str, Any], record: dict[str, Any]) -> None:
    """Immutable append — never edit/delete existing history rows."""
    history = list(state.get("history") or [])
    # Deduplicate by id (idempotent re-write of same decision)
    rid = str(record.get("id") or "")
    if rid and any(isinstance(h, dict) and str(h.get("id")) == rid for h in history):
        return
    history.append(record)
    state["history"] = history


def snooze_active(entry_row: dict[str, Any], *, now=None) -> bool:
    from .algorithms import ensure_aware
    from .algorithms import utcnow as _now

    now = ensure_aware(now or _now())
    until = parse_iso(entry_row.get("snooze_until"))
    return bool(until and until > now)
