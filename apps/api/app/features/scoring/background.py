"""Fire-and-forget session scoring after voice calls finalize."""

from __future__ import annotations

import asyncio
import logging

from app.config import settings

logger = logging.getLogger(__name__)

_score_inflight: set[str] = set()


def clear_score_inflight(session_id: str) -> None:
    """Allow a new background score run (e.g. after force rescore)."""
    _score_inflight.discard(str(session_id).strip())


def schedule_score_session(session_id: str) -> None:
    """
    Schedule ScoringEngine on the running event loop.

    Call from session-complete handlers so results pages do not depend on a
    single client POST that often races transcript flush.
    """
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        logger.warning("scoring: no running loop, skip schedule for %s", session_id)
        return

    sid = str(session_id).strip()
    if not sid:
        return
    if sid in _score_inflight:
        return
    _score_inflight.add(sid)

    async def _run() -> None:
        try:
            await score_session_background(sid)
        finally:
            _score_inflight.discard(sid)

    loop.create_task(_run())


async def score_session_background(session_id: str) -> None:
    """Wait briefly for transcript rows, then persist session_scores."""
    from app.features.scoring.engine import ScoringEngine

    try:
        engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)
        # Engine already polls for transcript (~30s). force=False keeps existing scores.
        result = await engine.score_session(session_id, force=False)
        if result:
            logger.info("scoring.background_ok session_id=%s", session_id)
        else:
            logger.warning(
                "scoring.background_pending session_id=%s (transcript not ready or too short)",
                session_id,
            )
    except Exception:
        logger.exception("scoring.background_failed session_id=%s", session_id)
