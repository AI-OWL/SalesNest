"""
Main Conversation Loop — Full orchestration.

Hot path: audio → STT → classify → sentiment → LLM → TTS

Key behaviours:
- Sentence-level streaming (first audio ≈ 450ms after user stops)
- Barge-in checked on every token
- Response start delay (personality-driven thinking pause)
- Never calls LLM for backchannels, noise, thinking fillers
"""

import asyncio
import time
from typing import TYPE_CHECKING

# Cap streamed TTS sentences per LLM turn on SalesNest training WS (shorter turns, less run-on).
_TRAINING_MAX_SENTENCES_PER_TURN = 3

import numpy as np
import structlog

from voice.config import voice_settings
from voice.core.audio_output import send_response_complete, send_state, send_transcript
from voice.core.llm_client import detect_sentence_boundary, stream_llm
from voice.core.session import State
from voice.core.stt_client import DeepgramSTTClient, STTException, STTResult
from voice.core.tts_engine import TTSEngine
from voice.intelligence.conversation_closer import close_conversation
from voice.intelligence.sentiment_tracker import SentimentTracker
from voice.intelligence.utterance_classifier import ClassificationType, UtteranceClassifier
from voice.persona.ssml_builder import normalise_for_tts
from voice.scenarios import backchannel as backchannel_mod
from voice.scenarios import edge_cases, error_recovery

if TYPE_CHECKING:
    from voice.core.session import ConversationSession

log = structlog.get_logger(__name__)

_classifier = UtteranceClassifier()


def _boost_quiet_utterance(audio_np: np.ndarray) -> np.ndarray:
    """Raise RMS for STT when the user speaks softly (same clip, less drop-outs)."""
    if len(audio_np) == 0:
        return audio_np
    f = audio_np.astype(np.float32)
    rms = float(np.sqrt(np.mean(f**2)))
    if rms < 60 or rms > 7500:
        return audio_np
    gain = min(3200.0 / max(rms, 1e-6), 12.0)
    return np.clip(f * gain, -32768, 32767).astype(np.int16)


async def handle_utterance(audio_np: np.ndarray, session: "ConversationSession") -> None:
    """
    Called by VADEngine on every completed utterance.
    Full hot path: audio → transcript → classify → route.
    """
    if session.state in (State.ENDED, State.CLOSING):
        return
    async with session.utterance_lock:
        await _handle_utterance_core(audio_np, session)


async def _handle_utterance_core(audio_np: np.ndarray, session: "ConversationSession") -> None:
    if session.state in (State.ENDED, State.CLOSING):
        return
    session.silence_handler.reset()

    # ── Audio quality gates ────────────────────────────────────────────────────
    if edge_cases.is_silence_or_noise(audio_np):
        return

    if edge_cases.is_poor_quality(audio_np):
        await edge_cases.handle_poor_audio_quality(session)
        return

    if edge_cases.is_too_quiet(audio_np):
        await edge_cases.handle_quiet_speech(session)
        return

    audio_np = _boost_quiet_utterance(audio_np)

    # ── Emotion analysis (non-blocking, fire-and-forget) ──────────────────────
    try:
        import time as _time

        from app.features.emotion.routes import store_emotion_frame
        from voice.emotion.analyzer import analyze_chunk

        _ts_ms = int(_time.time() * 1000) - int(getattr(session, "_start_ts", _time.time()) * 1000)
        _emotion = analyze_chunk(audio_np, session.session_id, max(0, _ts_ms))
        store_emotion_frame(session.session_id, _emotion)
        # Push emotion frame to frontend via WebSocket
        asyncio.create_task(
            session.ws.send_json(
                {
                    "type": "emotion_update",
                    "data": _emotion,
                }
            )
        )
    except Exception:
        pass  # Emotion analysis must never break the call

    # ── STT ────────────────────────────────────────────────────────────────────
    stt = DeepgramSTTClient(
        api_key=voice_settings.DEEPGRAM_API_KEY,
        language=session.stt_language,
        sample_rate=16_000,
    )
    try:
        result: STTResult = await stt.transcribe(audio_np)
    except STTException:
        await error_recovery.handle_stt_failure(session)
        return
    finally:
        await stt.close()

    transcript = result.transcript.strip()
    confidence = result.confidence

    if not transcript:
        return

    # Notify frontend of user transcript
    await send_transcript(session.ws, transcript, role="user")

    # Detect language switch
    if result.language and result.language not in ("en", session.stt_language.split("-")[0]):
        asyncio.create_task(edge_cases.handle_language_switch(session, result.language))

    # ── Classify ────────────────────────────────────────────────────────────────
    classification = _classifier.classify(transcript, confidence, session)

    # ── Update sentiment ────────────────────────────────────────────────────────
    tracker = SentimentTracker()
    session.sentiment = tracker.update(transcript)
    if session.sentiment != "neutral":
        session.history.add_system_note(f"[Sentiment update: user sounds {session.sentiment}]")

    log.info(
        "turn.classify",
        session_id=session.session_id,
        type=classification.type,
        sentiment=session.sentiment,
        transcript=transcript[:80],
        confidence=round(confidence, 3),
    )

    # ── Route ───────────────────────────────────────────────────────────────────
    ctype = classification.type

    if ctype == ClassificationType.NOISE_ONLY:
        return

    elif ctype == ClassificationType.LOW_CONFIDENCE:
        await error_recovery.handle_low_confidence(session)
        return

    elif ctype == ClassificationType.BACKCHANNEL:
        await backchannel_mod.acknowledge(session)
        return  # do NOT start new LLM turn

    elif ctype == ClassificationType.THINKING_FILLER:
        session.silence_handler.extend_grace(5.0)
        return

    elif ctype == ClassificationType.FAREWELL:
        await close_conversation(session, user_initiated=True)
        return

    elif ctype == ClassificationType.REPEAT_REQUEST:
        await edge_cases.handle_repeated_question(session, transcript)
        return

    elif ctype == ClassificationType.EMOTIONAL_OUTBURST:
        emotion = classification.emotion or session.sentiment
        if emotion == "frustrated":
            await edge_cases.handle_angry_user(session, transcript)
        elif emotion == "confused":
            await edge_cases.handle_confused_user(session, transcript)
        else:
            await process_full_utterance(transcript, session)
        return

    elif ctype == ClassificationType.TOPIC_CHANGE:
        # Topic change: add a pivot signal to context then process normally
        session.history.add_user(f"[Topic change] {transcript}")
        await process_full_utterance(transcript, session, topic_change=True)
        return

    else:  # FULL_UTTERANCE
        await process_full_utterance(transcript, session)


async def process_full_utterance(
    transcript: str,
    session: "ConversationSession",
    topic_change: bool = False,
) -> None:
    """
    LLM → TTS pipeline for a real user message.
    Sentence-level streaming: first sentence sent to TTS as soon as it's complete.
    """
    if topic_change:
        # Add pivot phrase before processing
        session.history.add_user(transcript)
    else:
        session.history.add_user(transcript)

    session.transition(State.PROCESSING)
    await send_state(session.ws, State.PROCESSING)

    # ── Response start delay (personality-driven thinking pause) ───────────────
    delay_ms = session.voice_params.get("response_start_delay_ms", 0)
    if delay_ms > 0:
        await asyncio.sleep(delay_ms / 1000.0)

    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    full_response = ""
    sentence_buffer = ""
    t0 = time.monotonic()
    sentences_spoken = 0
    training_cap = bool(getattr(session, "_compat_training_ws", False))

    try:
        async for token in stream_llm(session.history.get(), session):
            if session.state == State.BARGE_IN:
                break

            sentence_buffer += token
            full_response += token

            boundary = detect_sentence_boundary(sentence_buffer, min_len=8)
            if boundary > 0:
                sentence = sentence_buffer[:boundary].strip()
                sentence_buffer = sentence_buffer[boundary:].strip()

                if sentence:
                    clean = normalise_for_tts(sentence)
                    if not session.transition(State.BOT_SPEAKING):
                        # May already be in BOT_SPEAKING from prev sentence
                        pass
                    await send_state(session.ws, State.BOT_SPEAKING)
                    session.mark_bot_speech_start()

                    # Between-sentence pause
                    between_ms = session.voice_params.get("between_sentence_pause_ms", 120)
                    if full_response != sentence + " ":  # not first sentence
                        await asyncio.sleep(between_ms / 1000.0)

                    # Grace window clears after BARGE_IN_GRACE_MS
                    asyncio.create_task(_clear_grace(session))

                    session.tts_task = asyncio.create_task(tts.stream_sentence(clean, session))
                    await session.tts_task
                    session.bot_speaking = False
                    sentences_spoken += 1

                    if session.state == State.BARGE_IN:
                        break

                    if training_cap and sentences_spoken >= _TRAINING_MAX_SENTENCES_PER_TURN:
                        log.info(
                            "turn.training_sentence_cap",
                            session_id=session.session_id,
                            sentences=sentences_spoken,
                        )
                        break

        # ── Flush remaining buffer ──────────────────────────────────────────────
        if (
            sentence_buffer.strip()
            and session.state not in (State.BARGE_IN, State.ENDED)
            and not (training_cap and sentences_spoken >= _TRAINING_MAX_SENTENCES_PER_TURN)
        ):
            clean = normalise_for_tts(sentence_buffer.strip())
            session.transition(State.BOT_SPEAKING)
            await send_state(session.ws, State.BOT_SPEAKING)
            session.mark_bot_speech_start()
            asyncio.create_task(_clear_grace(session))
            session.tts_task = asyncio.create_task(tts.stream_sentence(clean, session))
            await session.tts_task
            session.bot_speaking = False

    except asyncio.CancelledError:
        log.info("event.barge_in", session_id=session.session_id, reason="cancelled")

    finally:
        if full_response.strip():
            clean_full = normalise_for_tts(full_response.strip())
            session.history.add_assistant(clean_full)
            session.last_bot_text = clean_full
            session.turn_count += 1

            await send_transcript(session.ws, clean_full, role="assistant")
            log.info(
                "turn.complete",
                session_id=session.session_id,
                turn=session.turn_count,
                duration_ms=int((time.monotonic() - t0) * 1000),
            )

        session.transition(State.LISTENING)
        await send_response_complete(session.ws)
        session.silence_handler.reset()
        # Same echo issue as opening: brief gate after each assistant turn.
        if getattr(session, "_compat_training_ws", False):
            session._ignore_mic_until = max(
                getattr(session, "_ignore_mic_until", 0.0),
                time.monotonic() + 0.48,
            )


async def _clear_grace(session: "ConversationSession") -> None:
    """Clear barge-in grace window after configured delay."""
    await asyncio.sleep(voice_settings.BARGE_IN_GRACE_MS / 1000.0)
    session.clear_barge_in_grace()
