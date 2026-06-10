"""Structured voice pipeline logging for debugging (filter on `voice.pipeline`)."""

from __future__ import annotations

from typing import Any, Optional

import structlog

from app.voice.config import voice_settings

log = structlog.get_logger(__name__)


def voice_pipeline(
    session_id: Optional[Any],
    stage: str,
    *,
    ms: Optional[int] = None,
    **fields: Any,
) -> None:
    if not getattr(voice_settings, "VOICE_PIPELINE_LOG", True):
        return
    payload: dict[str, Any] = {"stage": stage, **fields}
    if ms is not None:
        payload["ms"] = ms
    sid = str(session_id) if session_id is not None else None
    log.info("voice.pipeline", session_id=sid, **payload)
