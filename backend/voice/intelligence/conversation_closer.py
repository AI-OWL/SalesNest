"""
Conversation Closer — farewell detection and graceful session end.
"""

import asyncio
from typing import TYPE_CHECKING

import structlog

if TYPE_CHECKING:
    from voice.core.session import ConversationSession

log = structlog.get_logger(__name__)


async def close_conversation(session: "ConversationSession", user_initiated: bool = True) -> None:
    """
    Deliver a persona-appropriate goodbye and end the session.
    """
    from voice.core.session import State
    from voice.core.tts_engine import TTSEngine
    from voice.core.audio_output import send_session_end
    from voice.config import voice_settings

    if session.state == State.ENDED:
        return

    session.silence_handler.stop()
    session.transition(State.CLOSING)

    closing_style = session.voice_params.get("closing_style", "warm")
    name = session.persona.get("name", "")
    transcript = session.last_bot_text or ""

    closing_line = _get_closing_line(closing_style, name, user_initiated)

    log.info(
        "event.farewell",
        session_id=session.session_id,
        transcript=transcript[:60],
        user_initiated=user_initiated,
        closing_style=closing_style,
    )

    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    await tts.stream_sentence(closing_line, session)

    # 500ms buffer after TTS completes before closing WS
    await asyncio.sleep(0.5)
    session.transition(State.ENDED)
    await send_session_end(session.ws)

    log.info(
        "session.end",
        session_id=session.session_id,
        turns=session.turn_count,
        duration_sec=round(__import__("time").monotonic() - session.session_start_ts, 1),
        reason="user_farewell" if user_initiated else "silence_timeout",
    )


def _get_closing_line(style: str, name: str, user_initiated: bool) -> str:
    import random

    warm_closings = [
        "It was really great talking with you. Take care, and don't hesitate to reach out anytime. Goodbye!",
        "Lovely speaking with you. Hope to chat again soon — take care! Bye now.",
        "Thanks so much for your time today. Wishing you a great rest of your day! Goodbye.",
    ]
    brief_closings = [
        "Got it — take care. Goodbye.",
        "Thanks for calling. Bye.",
        "All the best. Goodbye.",
    ]
    elaborate_closings = [
        f"It's been a genuine pleasure speaking with you today. I really hope what we discussed is helpful. Please feel free to reach out anytime. Take good care of yourself — goodbye!",
        f"Thank you so much for your time — I really appreciate the conversation. Wishing you all the very best. Goodbye for now!",
    ]
    timeout_closings = [
        "It seems like now might not be the best time — feel free to call back whenever you're ready. Take care! Goodbye.",
        "I'll let you go — feel free to reach out anytime. Goodbye!",
    ]

    if not user_initiated:
        return random.choice(timeout_closings)
    if style == "warm":
        return random.choice(warm_closings)
    if style == "brief":
        return random.choice(brief_closings)
    if style == "elaborate":
        return random.choice(elaborate_closings)
    return random.choice(warm_closings)
