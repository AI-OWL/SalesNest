"""
Barge-In Handler — Immediate speech interruption.
"""

import structlog

log = structlog.get_logger(__name__)


async def handle_barge_in(session) -> None:
    """
    Called when VAD detects speech while bot is speaking (and not in grace window).
    Bot speech is already cancelled by vad_engine.
    Transition back to LISTENING is handled by main loop after this returns.
    """
    from app.voice.core.session import State

    log.info(
        "event.barge_in",
        session_id=session.session_id,
        bot_was_speaking=session.bot_speaking,
    )
    # Bot speech already cancelled by VADEngine.
    # Transition handled by caller.
    session.transition(State.BARGE_IN)
    await session.cancel_bot_speech()
    session.transition(State.LISTENING)
