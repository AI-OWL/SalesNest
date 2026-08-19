"""Fire-and-forget session scoring after voice calls finalize."""

from __future__ import annotations

import asyncio
import logging

from app.config import settings

logger = logging.getLogger(__name__)

_score_inflight: set[str] = set()
_score_retries: dict[str, int] = {}
_MAX_BG_RETRIES = 4


def clear_score_inflight(session_id: str) -> None:
    """Allow a new background score run (e.g. after force rescore)."""
    sid = str(session_id).strip()
    _score_inflight.discard(sid)
    _score_retries.pop(sid, None)


def schedule_score_session(session_id: str) -> None:
    """
    Schedule ScoringEngine on the running event loop.

    Call from session-complete handlers and from GET /scores when results are
    still pending so the UI does not depend on a single client POST that races
    transcript flush.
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
            ok = await score_session_background(sid)
            if ok:
                _score_retries.pop(sid, None)
                return
            n = _score_retries.get(sid, 0)
            if n >= _MAX_BG_RETRIES:
                logger.warning(
                    "scoring.background_gave_up session_id=%s after %s retries", sid, n
                )
                return
            _score_retries[sid] = n + 1
            wait = min(40.0, 8.0 * (2**n))
            logger.info(
                "scoring.background_retry session_id=%s attempt=%s wait=%.1fs",
                sid,
                n + 1,
                wait,
            )
            loop.create_task(_retry_later(sid, wait))
        finally:
            _score_inflight.discard(sid)

    loop.create_task(_run())


async def _retry_later(session_id: str, wait: float) -> None:
    await asyncio.sleep(wait)
    schedule_score_session(session_id)


async def score_session_background(session_id: str) -> bool:
    """Wait briefly for transcript rows, then persist session_scores. True if a row exists."""
    from app.features.scoring.engine import ScoringEngine

    try:
        engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)
        result = await engine.score_session(session_id, force=False)
        if result:
            logger.info("scoring.background_ok session_id=%s", session_id)
            return True
        logger.warning(
            "scoring.background_pending session_id=%s (transcript not ready)",
            session_id,
        )
        return False
    except Exception:
        logger.exception("scoring.background_failed session_id=%s", session_id)
        return False
