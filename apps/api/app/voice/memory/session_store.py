"""
Session Store — In-memory session registry (no Redis required).

Stores active sessions by session_id.
Includes SQLite logging for transcripts.
"""

import asyncio
import json
import sqlite3
import time
from pathlib import Path
from typing import TYPE_CHECKING, Dict, Optional

import structlog

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession

log = structlog.get_logger(__name__)

# ── In-memory store ────────────────────────────────────────────────────────────

_sessions: Dict[str, "ConversationSession"] = {}
_lock = asyncio.Lock()

DB_PATH = Path("voice_sessions.db")


def _init_db() -> None:
    conn = sqlite3.connect(str(DB_PATH))
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS voice_sessions (
            session_id   TEXT PRIMARY KEY,
            persona_name TEXT,
            started_at   REAL,
            ended_at     REAL,
            turns        INTEGER,
            transcript   TEXT,
            sentiment    TEXT
        )
    """
    )
    conn.commit()
    conn.close()


_init_db()


async def register_session(session: "ConversationSession") -> None:
    async with _lock:
        _sessions[session.session_id] = session
    log.info("session_store.registered", session_id=session.session_id)


async def get_session(session_id: str) -> Optional["ConversationSession"]:
    async with _lock:
        return _sessions.get(session_id)


async def remove_session(session_id: str) -> None:
    async with _lock:
        session = _sessions.pop(session_id, None)
    if session:
        await _persist_session(session)
    log.info("session_store.removed", session_id=session_id)


async def close_all_sessions() -> None:
    async with _lock:
        ids = list(_sessions.keys())
    for sid in ids:
        await remove_session(sid)


def _history_messages_for_persist(session: "ConversationSession") -> list:
    """User/assistant turns only (ConversationHistory or legacy list)."""
    h = session.history
    if hasattr(h, "get") and callable(getattr(h, "get")):
        return [m for m in h.get() if m.get("role") in ("user", "assistant")]
    if isinstance(h, list):
        return [m for m in h if m.get("role") != "system"]
    return []


async def _persist_session(session: "ConversationSession") -> None:
    transcript_json = json.dumps(
        _history_messages_for_persist(session),
        ensure_ascii=False,
    )
    try:
        conn = sqlite3.connect(str(DB_PATH))
        conn.execute(
            """
            INSERT OR REPLACE INTO voice_sessions
            (session_id, persona_name, started_at, ended_at, turns, transcript, sentiment)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session.session_id,
                session.persona.get("name", ""),
                session.session_start_ts,
                time.monotonic(),
                session.turn_count,
                transcript_json,
                session.sentiment,
            ),
        )
        conn.commit()
        conn.close()
    except Exception as exc:
        log.warning("session_store.persist_failed", error=str(exc))


async def get_transcript(session_id: str) -> Optional[list]:
    try:
        conn = sqlite3.connect(str(DB_PATH))
        row = conn.execute(
            "SELECT transcript FROM voice_sessions WHERE session_id = ?", (session_id,)
        ).fetchone()
        conn.close()
        if row:
            return json.loads(row[0])
    except Exception:
        pass
    return None
