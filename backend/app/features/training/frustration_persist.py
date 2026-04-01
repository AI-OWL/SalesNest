"""Persist frustration summary JSON on training_sessions (for report cards)."""

from __future__ import annotations

import uuid
from typing import Any, Dict, Optional

from app.database import get_db_session
from app.models.training_sessions import TrainingSession


def persist_frustration_summary(session_id: str, summary: Dict[str, Any]) -> None:
    try:
        sid = uuid.UUID(str(session_id).strip())
    except ValueError:
        return
    with get_db_session() as db:
        row = db.query(TrainingSession).filter(TrainingSession.id == sid).first()
        if row:
            row.frustration_summary_json = summary


def fetch_frustration_summary_sync(session_id: str) -> Optional[Dict[str, Any]]:
    try:
        sid = uuid.UUID(str(session_id).strip())
    except ValueError:
        return None
    with get_db_session() as db:
        row = db.query(TrainingSession).filter(TrainingSession.id == sid).first()
        if not row:
            return None
        data = getattr(row, "frustration_summary_json", None)
        if data is None:
            return None
        if isinstance(data, dict):
            return data
        return dict(data)
