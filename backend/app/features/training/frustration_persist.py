"""Persist frustration summary JSON on training_sessions (for report cards)."""

from __future__ import annotations

import json
import logging
import uuid
from typing import Any, Dict, Optional

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import load_only

from app.database import get_db_session
from app.models.training_sessions import TrainingSession

logger = logging.getLogger(__name__)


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
    try:
        with get_db_session() as db:
            row = (
                db.query(TrainingSession)
                .options(load_only(TrainingSession.frustration_summary_json))
                .filter(TrainingSession.id == sid)
                .first()
            )
            if not row:
                return None
            data = getattr(row, "frustration_summary_json", None)
            if data is None:
                return None
            if isinstance(data, dict):
                return data
            if isinstance(data, str):
                try:
                    parsed = json.loads(data)
                    return parsed if isinstance(parsed, dict) else None
                except (json.JSONDecodeError, TypeError):
                    return None
            if isinstance(data, (list, tuple)):
                return None
            try:
                if hasattr(data, "keys"):
                    return dict(data)
            except (TypeError, ValueError):
                pass
            return None
    except SQLAlchemyError as e:
        # Column missing before migration, or other DB issues — report card should still load.
        logger.warning("fetch_frustration_summary_sync skipped: %s", e)
        return None
