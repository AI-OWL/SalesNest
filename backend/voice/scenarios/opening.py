"""
Opening — Conversation initiation logic.
Bot ALWAYS opens the conversation — do not wait for user.
"""

import asyncio
import random
from typing import TYPE_CHECKING

import structlog

if TYPE_CHECKING:
    from voice.core.session import ConversationSession

log = structlog.get_logger(__name__)

# ── Opener templates ──────────────────────────────────────────────────────────

OPENERS = {
    "warm_energetic": [
        "Hey there! This is {name}. How are you doing today?",
        "Hi! Great to connect — I'm {name}. What's on your mind?",
        "Hello! {name} here — so glad you called. How can I help?",
    ],
    "formal_precise": [
        "Hello, this is {name}. How may I assist you today?",
        "Good day. You've reached {name}. What can I help you with?",
        "Hello. {name} speaking. How can I be of assistance?",
    ],
    "creative_curious": [
        "Hey! {name} here — I love a good conversation. What are we exploring today?",
        "Hi there! I'm {name} — what's going on in your world?",
        "Hello! {name} here — what's on your mind?",
    ],
    "gentle_careful": [
        "Hello, this is {name}. I'm here whenever you're ready.",
        "Hi there — {name} speaking. Take your time, no rush.",
        "Hello. {name} here — no rush at all, I'm listening.",
    ],
    "default": [
        "Hi, this is {name}. What can I help you with today?",
        "Hello! {name} here — how can I help?",
        "Hi there! I'm {name} — what can I do for you?",
    ],
}

OPENING_SILENCE_PROMPTS = [
    "Hello? Can you hear me okay?",
    "Hi there — just checking if you can hear me.",
    "Hello? I'm here whenever you're ready.",
]

# When the bot plays the *prospect* (buyer) on a sales practice call — answer like a real callee.
PROSPECT_OPENERS = {
    "warm_energetic": [
        "Hello?",
        "Yeah, hi — this is {name}.",
        "Hello, {name} speaking.",
    ],
    "formal_precise": [
        "Hello, {name}.",
        "Yes, this is {name}.",
        "Hello — {name} speaking. Who's calling?",
    ],
    "creative_curious": [
        "Hey, hello?",
        "Hi, {name} here — what's up?",
        "Hello?",
    ],
    "gentle_careful": [
        "Hello…",
        "Hi, this is {name}.",
        "Hello?",
    ],
    "default": [
        "Hello?",
        "Hi, {name} speaking.",
        "Yeah, hello — {name} here.",
        "Hello, who's this?",
    ],
}


async def deliver_opening(session: "ConversationSession") -> None:
    """
    Deliver the bot's opening greeting.
    Called once after WebSocket connects.
    """
    from voice.core.session import State
    from voice.core.tts_engine import TTSEngine
    from voice.core.audio_output import send_state
    from voice.config import voice_settings

    opening_style = session.voice_params.get("opening_style", "default")
    name = session.persona.get("name", "there")
    if session.persona.get("voice_opening_mode") == "prospect":
        templates = PROSPECT_OPENERS.get(opening_style, PROSPECT_OPENERS["default"])
    else:
        templates = OPENERS.get(opening_style, OPENERS["default"])
    opener = random.choice(templates).format(name=name)

    log.info(
        "opening.deliver",
        session_id=session.session_id,
        style=opening_style,
        opener=opener,
    )

    session.transition(State.OPENING)
    await send_state(session.ws, State.OPENING)

    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    session.mark_bot_speech_start()
    await tts.stream_sentence(opener, session)
    session.bot_speaking = False

    session.transition(State.LISTENING)
    await send_state(session.ws, State.LISTENING)

    # Start silence cascade
    session.silence_handler.start()

    # Check for silence at opening after 3s
    asyncio.create_task(_opening_silence_check(session))


async def _opening_silence_check(session: "ConversationSession") -> None:
    """
    If user says nothing for 3 seconds after opener, prompt gently.
    """
    from voice.core.session import State
    from voice.core.tts_engine import TTSEngine
    from voice.config import voice_settings

    await asyncio.sleep(3.5)

    if session.state != State.LISTENING or session.turn_count > 0:
        return  # user already responded

    prompt = random.choice(OPENING_SILENCE_PROMPTS)
    log.info("opening.silence_prompt", session_id=session.session_id, prompt=prompt)

    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    session.mark_bot_speech_start()
    await tts.stream_sentence(prompt, session)
    session.bot_speaking = False
