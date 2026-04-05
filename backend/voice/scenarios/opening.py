"""
Opening — Conversation initiation for voice training.

Prospect-mode inbound: the AI customer speaks first with a caller-appropriate opener.
Prospect-mode outbound: the rep speaks first; the prospect stays silent until the rep talks.
"""

import random
import time
from typing import TYPE_CHECKING, Any, Literal, TypedDict

import structlog

CallDirection = Literal["inbound", "outbound"]


class OpeningLineConfig(TypedDict, total=False):
    """How the first spoken turn should be handled for training voice sessions."""

    customer_speaks_first: bool
    inbound_reason_hint: str
    notes_for_system_prompt: str


def should_customer_speak_first(call_direction: CallDirection, scenario_metadata: dict) -> bool:
    """
    Inbound: customer called us → customer speaks first.
    Outbound: rep called customer → rep speaks first (prospect waits silently).
    """
    _ = scenario_metadata
    return call_direction == "inbound"


def get_opening_line_config(
    call_direction: CallDirection,
    persona: Any,
    scenario_metadata: dict,
    current_emotion: Any,
) -> OpeningLineConfig:
    """
    Returns config for how the call starts (used by higher-level orchestrators / prompts).
    """
    _ = (persona, current_emotion)
    reason = str(
        scenario_metadata.get("inbound_reason")
        or scenario_metadata.get("scenario_title")
        or scenario_metadata.get("title")
        or ""
    ).strip()
    if call_direction == "inbound":
        return {
            "customer_speaks_first": True,
            "inbound_reason_hint": reason,
            "notes_for_system_prompt": "You placed this call; open with a natural greeting and your motive.",
        }
    return {
        "customer_speaks_first": False,
        "inbound_reason_hint": "",
        "notes_for_system_prompt": "The rep called you; wait for them to speak first, then answer like a real callee.",
    }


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
            if direction == "outbound":
                # Rep placed the call — prospect stays silent until the rep speaks first.
                session.history.add_system_note(
                    "[Call context] The sales rep called you. The line is live but you have not spoken yet. "
                    "Do not speak until the rep talks first; then answer like a real callee (brief, possibly guarded)."
                )
                session.transition(State.LISTENING)
                await send_state(session.ws, State.LISTENING)
                session.silence_handler.start()
                return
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
