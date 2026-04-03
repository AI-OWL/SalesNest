"""
Opening — Conversation initiation logic.
Bot ALWAYS opens the conversation — do not wait for user.
"""

import random
import time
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

# When the bot plays the *customer* (buyer/seller/client) on a real estate practice call — answer like a real callee.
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
        "This is {name}.",
        "Yeah?",
        "Hello — who's calling?",
    ],
}

# Prospect initiated the call (inbound to the rep) — you are not a surprised callee.
INBOUND_PROSPECT_OPENERS = {
    "warm_energetic": [
        "Hi — {name} here. Thanks for picking up.",
        "Hey, it's {name}. I had a quick question.",
        "Hi there, {name} calling — is now still an okay time?",
    ],
    "formal_precise": [
        "Hello, this is {name}. I'm returning your message.",
        "Good afternoon — {name}. I wanted to follow up on something.",
        "Hello, {name} here. Do you have a moment?",
    ],
    "creative_curious": [
        "Hey! {name} — I saw your info and wanted to reach out.",
        "Hi, it's {name}. I'm curious about something you posted.",
        "Hello — {name} here. Hoping you can point me in the right direction.",
    ],
    "gentle_careful": [
        "Hi… {name} here. Sorry to bother — is this a good time?",
        "Hello, this is {name}. I was hoping to ask a quick question.",
        "Hi, {name} speaking — I won't take long.",
    ],
    "default": [
        "Hi, this is {name}. Thanks for taking my call.",
        "Hello — {name}. I reached out because I had a question.",
        "Hey, {name} here. Is now okay for a quick chat?",
    ],
}


async def deliver_opening(session: "ConversationSession") -> None:
    """
    Deliver the bot's opening greeting.
    Called once after WebSocket connects.
    """
    from voice.config import voice_settings
    from voice.core.audio_output import send_state
    from voice.core.session import State
    from voice.core.tts_engine import TTSEngine

    opening_style = session.voice_params.get("opening_style", "default")
    override = getattr(session, "opening_line_override", None)
    if isinstance(override, str) and override.strip():
        opener = override.strip()
        opening_style = "scenario_scripted"
    else:
        name = session.persona.get("name", "there")
        if session.persona.get("voice_opening_mode") == "prospect":
            direction = getattr(session, "_call_direction", "outbound")
            if direction == "inbound":
                templates = INBOUND_PROSPECT_OPENERS.get(
                    opening_style, INBOUND_PROSPECT_OPENERS["default"]
                )
            else:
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

    # Speaker bleed / room echo often triggers a bogus VAD utterance right after TTS ends.
    session._ignore_mic_until = max(
        getattr(session, "_ignore_mic_until", 0.0),
        time.monotonic() + 0.55,
    )

    session.add_to_history("assistant", opener)

    eng = getattr(session, "_frustration_engine", None)
    if eng is not None:
        eng.record_persona_turn(opener)

    session.transition(State.LISTENING)
    await send_state(session.ws, State.LISTENING)

    # Single idle timer — no stacked hold/check-in prompts (avoids overlapping TTS).
    session.silence_handler.start()
