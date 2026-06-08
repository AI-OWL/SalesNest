"""
Conversation Closer — farewell detection and graceful session end.
"""

import asyncio
from typing import TYPE_CHECKING

import structlog

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession

log = structlog.get_logger(__name__)


async def close_conversation(
    session: "ConversationSession",
    user_initiated: bool = True,
    *,
    notify_client: bool = True,
    play_farewell_audio: bool = True,
    idle_timeout: bool = False,
    max_duration_timeout: bool = False,
) -> None:
    """
    Deliver a persona-appropriate goodbye and end the session.

    notify_client:
      If False, skip send_session_end — caller sends a richer payload (e.g. compat_router finally).
    play_farewell_audio:
      If False (user tapped hang up), stop immediately — no long second monologue / overlapping voices.
    """
    from app.voice.config import voice_settings
    from app.voice.core.audio_output import send_response_complete, send_session_end
    from app.voice.core.session import State
    from app.voice.core.tts_engine import TTSEngine

    if session.state == State.ENDED:
        return

    session.silence_handler.stop()
    await session.cancel_bot_speech()
    session.transition(State.CLOSING)

    closing_style = session.voice_params.get("closing_style", "warm")
    name = session.persona.get("name", "")
    transcript = session.last_bot_text or ""

    log.info(
        "event.farewell",
        session_id=session.session_id,
        transcript=transcript[:60],
        user_initiated=user_initiated,
        closing_style=closing_style,
        play_farewell_audio=play_farewell_audio,
        idle_timeout=idle_timeout,
        max_duration_timeout=max_duration_timeout,
    )

    if play_farewell_audio:
        closing_line = _get_closing_line(
            closing_style,
            name,
            user_initiated,
            idle_timeout=idle_timeout,
            max_duration_timeout=max_duration_timeout,
        )
        tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
        session.mark_bot_speech_start()
        try:
            await asyncio.wait_for(
                tts.stream_sentence(closing_line, session),
                timeout=voice_settings.TTS_CLOSING_TIMEOUT_SEC,
            )
        except asyncio.TimeoutError:
            log.warning(
                "event.farewell_tts_timeout",
                session_id=session.session_id,
                timeout_sec=voice_settings.TTS_CLOSING_TIMEOUT_SEC,
            )
        session.bot_speaking = False
        await asyncio.sleep(0.2)
    else:
        # Short ack so the client clears any "still speaking" UI, then cut.
        await send_response_complete(session.ws)

    session.transition(State.ENDED)
    # Training compat WebSocket sends one consolidated session_ended in compat_router finally.
    is_compat = getattr(session, "_compat_training_ws", False)
    if notify_client and not is_compat:
        await send_session_end(session.ws)

    log.info(
        "session.end",
        session_id=session.session_id,
        turns=session.turn_count,
        duration_sec=round(__import__("time").monotonic() - session.session_start_ts, 1),
        reason=(
            "user_farewell"
            if user_initiated
            else ("max_duration" if max_duration_timeout else "silence_timeout")
        ),
    )


def _get_closing_line(
    style: str,
    name: str,
    user_initiated: bool,
    *,
    idle_timeout: bool = False,
    max_duration_timeout: bool = False,
) -> str:
    import random

    if max_duration_timeout:
        return random.choice(
            [
                "That's our time for this practice session — great work. Talk soon!",
                "We've hit the session limit — thanks for practicing. Take care!",
            ]
        )

    idle_short = [
        "I'll let you go — catch you another time. Bye!",
        "No worries — ping me when you're free. Take care!",
        "Sounds like you're busy — talk soon. Bye!",
    ]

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
        "I'll let you go — feel free to call back when you're ready. Take care!",
        "Sounds like a busy moment — reach out anytime. Bye!",
    ]

    if not user_initiated and idle_timeout:
        return random.choice(idle_short)
    if not user_initiated:
        return random.choice(timeout_closings)
    if style == "warm":
        return random.choice(warm_closings)
    if style == "brief":
        return random.choice(brief_closings)
    if style == "elaborate":
        return random.choice(elaborate_closings)
    return random.choice(warm_closings)
