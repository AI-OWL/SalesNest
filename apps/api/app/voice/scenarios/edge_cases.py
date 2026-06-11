"""
Edge Cases — All difficult conversation scenarios.

1. Fast speech
2. Background noise
3. Angry user
4. Incoherent speech
5. Repeated question
6. Sentence completion
7. Identity question (are you a bot?)
8. Simultaneous speech
9. Quiet speech
10. Language switch
11. Poor audio quality
12. Phone put down
"""

import asyncio
import random
from typing import TYPE_CHECKING

import numpy as np
import structlog

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession

log = structlog.get_logger(__name__)


# ── Shared speak helper ────────────────────────────────────────────────────────


async def _speak(text: str, session: "ConversationSession") -> None:
    from app.voice.config import voice_settings
    from app.voice.core.tts_engine import TTSEngine

    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    session.mark_bot_speech_start()
    await tts.stream_sentence(text, session)
    session.bot_speaking = False


# ── 1. Fast speech ────────────────────────────────────────────────────────────


async def handle_fast_speech(session: "ConversationSession") -> None:
    phrases = [
        "Sorry, you were going a bit fast — could you say that again?",
        "I missed that — would you mind slowing down just a touch?",
        "Apologies, I didn't quite catch all of that — could you repeat?",
    ]
    await _speak(random.choice(phrases), session)


# ── 2. Background noise ────────────────────────────────────────────────────────


async def handle_background_noise(session: "ConversationSession") -> None:
    from app.voice.core.session import State

    await asyncio.sleep(3)
    if session.state == State.LISTENING:
        await _speak(
            "Hello? I'm having a little trouble hearing you — could you try again?",
            session,
        )


# ── 3. Angry user ─────────────────────────────────────────────────────────────


async def handle_angry_user(session: "ConversationSession", transcript: str) -> None:
    """Step 1: Acknowledge emotion. Step 2: Slow down. Step 3: Help."""
    ack_phrases = [
        "I completely hear you — I'm really sorry you're dealing with this.",
        "That sounds genuinely frustrating, and I want to fix it for you.",
        "I understand, and I'm sorry this has been such a difficult experience.",
    ]
    await _speak(random.choice(ack_phrases), session)

    # Slow TTS rate by 10% for this turn
    original_rate = session.voice_params.get("speech_rate", "100%")
    try:
        pct = float(original_rate.replace("%", "")) * 0.90
        session.voice_params["speech_rate"] = f"{int(pct)}%"
    except ValueError:
        pass

    await _process_full(transcript, session)

    session.voice_params["speech_rate"] = original_rate


# ── 4. Incoherent speech ──────────────────────────────────────────────────────


async def handle_incoherent(session: "ConversationSession") -> None:
    phrases = [
        "I want to make sure I understand you — could you tell me what you need?",
        "I'm not quite following — would you mind explaining in a different way?",
        "Sorry about that — I didn't quite get that. Could you say it once more?",
    ]
    await _speak(random.choice(phrases), session)


# ── 5. Repeated question ──────────────────────────────────────────────────────


async def handle_repeated_question(session: "ConversationSession", transcript: str) -> None:
    """Rephrase last bot response — never repeat verbatim."""
    from app.voice.core.llm_client import stream_llm

    prompt = (
        f'The user asked essentially the same question again: "{transcript}"\n'
        f'Your previous answer was: "{session.last_bot_text}"\n'
        "Rephrase your answer using completely different words. Make it clearer and simpler.\n"
        "If you used a technical explanation before, use an analogy this time."
    )
    messages = list(session.history.get()) + [{"role": "user", "content": prompt}]
    text = ""
    async for token in stream_llm(messages, session):
        text += token
    if text.strip():
        await _speak(text.strip(), session)
        session.history.add_assistant(text.strip())
        session.last_bot_text = text.strip()


# ── 6. Sentence completion ────────────────────────────────────────────────────


async def handle_sentence_completion(session: "ConversationSession", transcript: str) -> None:
    affirmations = ["Exactly!", "That's right.", "Exactly that — yes.", "Precisely."]
    await _speak(random.choice(affirmations), session)


# ── 7. Identity question ──────────────────────────────────────────────────────


async def handle_identity_question(session: "ConversationSession", transcript: str) -> None:
    from app.voice.core.llm_client import stream_llm

    name = session.persona.get("name", "Aria")
    prompt = (
        f'The user asked: "{transcript}"\n'
        f"They want to know if you are human or AI.\n"
        f"Respond as {name} in character.\n"
        f'On the first ask: be warm and deflecting: "I\'m {name} — here to help!"\n'
        f"If they push a second time: be brief and honest, then redirect."
    )
    messages = list(session.history.get()) + [{"role": "user", "content": prompt}]
    text = ""
    async for token in stream_llm(messages, session):
        text += token
    if text.strip():
        await _speak(text.strip(), session)
        session.history.add_assistant(text.strip())


# ── 8. Simultaneous speech ────────────────────────────────────────────────────


async def handle_simultaneous_speech(session: "ConversationSession") -> None:
    from app.voice.core.session import State

    yield_phrases = ["Sorry — you go first.", "Go ahead.", "Sorry about that — please go on."]
    await _speak(random.choice(yield_phrases), session)
    session.transition(State.LISTENING)


# ── 9. Quiet speech ────────────────────────────────────────────────────────────


async def handle_quiet_speech(session: "ConversationSession") -> None:
    phrases = [
        "I'm having a little trouble hearing you — could you speak up just a bit?",
        "You might be a bit quiet on my end — could you speak a little louder?",
    ]
    await _speak(random.choice(phrases), session)


# ── 10. Language switch ────────────────────────────────────────────────────────


async def handle_language_switch(session: "ConversationSession", detected_lang: str) -> None:
    session.stt_language = detected_lang
    acknowledgments = {
        "es": "Claro, podemos continuar en español.",
        "fr": "Bien sûr, nous pouvons continuer en français.",
        "de": "Natürlich, wir können auf Deutsch weitermachen.",
        "hi": "बिल्कुल, हम हिंदी में जारी रख सकते हैं।",
    }
    ack = acknowledgments.get(detected_lang, "Of course — I'll follow your lead.")
    await _speak(ack, session)


# ── 11. Poor audio quality ────────────────────────────────────────────────────


async def handle_poor_audio_quality(session: "ConversationSession") -> None:
    phrases = [
        "Apologies — the connection seems a bit choppy. Could you say that again?",
        "I think we had a bad connection there — could you repeat that?",
    ]
    await _speak(random.choice(phrases), session)


# ── 12. Phone put down ────────────────────────────────────────────────────────


async def handle_phone_put_down(session: "ConversationSession") -> None:
    from app.voice.core.session import State

    await asyncio.sleep(8)
    if session.state == State.LISTENING:
        await _speak("I'll hold on — take your time.", session)
    await asyncio.sleep(10)
    if session.state == State.LISTENING:
        from app.voice.intelligence.conversation_closer import close_conversation

        await close_conversation(session, user_initiated=False)


# ── 13. Confused user ─────────────────────────────────────────────────────────


async def handle_confused_user(session: "ConversationSession", transcript: str) -> None:
    from app.voice.core.llm_client import stream_llm

    prompt = (
        f'The user seems confused. They said: "{transcript}"\n'
        "Clarify using simpler language. Use an analogy. "
        "Offer to re-explain from a different angle. Be patient and warm."
    )
    messages = list(session.history.get()) + [{"role": "user", "content": transcript}]
    # Inject clarification instruction
    messages[-1]["content"] = (
        transcript + "\n[Note: Clarify simply — user seems confused. Use an analogy if helpful.]"
    )
    text = ""
    async for token in stream_llm(messages, session):
        text += token
    if text.strip():
        await _speak(text.strip(), session)
        session.history.add_assistant(text.strip())
        session.last_bot_text = text.strip()


# ── Internal: process full utterance for edge case routing ────────────────────


async def _process_full(transcript: str, session: "ConversationSession") -> None:
    """Minimal full-utterance processing used by edge cases."""
    from app.voice.core.main_loop import process_full_utterance

    await process_full_utterance(transcript, session)


# ── Audio quality checks ──────────────────────────────────────────────────────


def is_silence_or_noise(audio: np.ndarray) -> bool:
    if len(audio) == 0:
        return True
    rms = float(np.sqrt(np.mean(audio.astype(np.float32) ** 2)))
    # Low threshold so soft / distant mic isn’t discarded as “silence”
    return rms < 22


def is_poor_quality(audio: np.ndarray) -> bool:
    """Detect clipping: > 5% samples at max int16 value."""
    if len(audio) == 0:
        return False
    clipped = np.sum(np.abs(audio) >= 32700)
    return (clipped / len(audio)) > 0.05


def is_too_quiet(audio: np.ndarray) -> bool:
    """Only nag when barely above noise floor (soft talk should reach STT, not this path)."""
    if len(audio) == 0:
        return False
    rms = float(np.sqrt(np.mean(audio.astype(np.float32) ** 2)))
    return 22 <= rms < 48
