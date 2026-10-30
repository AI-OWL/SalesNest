"""Practice Desk chats saved per account, so they follow the rep to any browser and never leak to another."""

from __future__ import annotations

import json
from pathlib import Path
from threading import Lock
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import text

from app.database import get_db_session

MAX_STATE_BYTES = 5 * 1024 * 1024

_MIGRATION = Path(__file__).resolve().parents[3] / "migrations" / "open_house_desk_states.sql"
_ready = False
_ready_lock = Lock()


class DeskStateError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


def _ensure_table(db) -> None:
    """The table is created on first use so the desk works before anyone runs the migration by hand."""
    global _ready
    if _ready:
        return
    with _ready_lock:
        if _ready:
            return
        db.execute(text(_MIGRATION.read_text()))
        db.commit()
        _ready = True


def _valid(state: Any) -> bool:
    return (
        isinstance(state, dict)
        and isinstance(state.get("chats"), list)
        and isinstance(state.get("folders"), list)
    )


def load_state(user_id: UUID) -> tuple[Optional[dict], Optional[str]]:
    with get_db_session() as db:
        _ensure_table(db)
        row = db.execute(
            text("SELECT state, updated_at FROM open_house_desk_states WHERE user_id = :user_id"),
            {"user_id": str(user_id)},
        ).first()
    if row is None or not _valid(row[0]):
        return None, None
    return row[0], row[1].isoformat() if row[1] else None


def save_state(user_id: UUID, state: dict) -> str:
    if not _valid(state):
        raise DeskStateError("The desk needs chats and folders lists.", 422)
    payload = json.dumps(state, separators=(",", ":"))
    if len(payload.encode("utf-8")) > MAX_STATE_BYTES:
        raise DeskStateError(
            "The desk is too large to save. Delete some old chats and try again.", 413
        )
    with get_db_session() as db:
        _ensure_table(db)
        row = db.execute(
            text(
                "INSERT INTO open_house_desk_states (user_id, state, updated_at) "
                "VALUES (:user_id, CAST(:state AS JSONB), now()) "
                "ON CONFLICT (user_id) DO UPDATE SET state = EXCLUDED.state, updated_at = now() "
                "RETURNING updated_at"
            ),
            {"user_id": str(user_id), "state": payload},
        ).first()
    return row[0].isoformat()
