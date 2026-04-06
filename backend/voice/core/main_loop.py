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
import copy
import re
import time
from typing import TYPE_CHECKING

# Cap streamed TTS sentences per LLM turn on SalesNest training WS (shorter turns, less run-on).
_TRAINING_MAX_SENTENCES_PER_TURN = 3

import numpy as np
import structlog

from voice.audio.input_validator import InputValidator
from voice.audio.transcript_cleaner import clean_transcript
from voice.config import voice_settings
from voice.core.audio_output import send_response_complete, send_state, send_transcript
from voice.core.llm_client import detect_sentence_boundary, stream_llm
from voice.core.session import State
from voice.core.stt_client import DeepgramSTTClient, STTException, STTResult
from voice.core.tts_engine import TTSEngine
from voice.frustration.integration import persona_first_name_used
from voice.frustration.models import FrustrationLevel
from voice.intelligence.conversation_closer import close_conversation
from voice.intelligence.sentiment_tracker import SentimentTracker
from voice.intelligence.utterance_classifier import ClassificationType, UtteranceClassifier
from voice.persona.ssml_builder import normalise_for_tts
from voice.scenarios import backchannel as backchannel_mod
from voice.scenarios import edge_cases, error_recovery
from voice.timing.response_timer import ResponseTimer

if TYPE_CHECKING:
    from voice.core.session import ConversationSession

log = structlog.get_logger(__name__)

_classifier = UtteranceClassifier()


def _sentiment_to_score(label: str) -> float:
    return {
        "positive": 0.45,
        "neutral": 0.0,
        "confused": -0.15,
        "frustrated": -0.65,
    }.get((label or "neutral").lower(), 0.0)


def _apply_emotion_tts_overrides(session: "ConversationSession", od: dict) -> None:
    if not od:
        return
    vp = session.voice_params
    mult = float(od.get("speech_rate_mult") or 1.0)
    sr = str(vp.get("speech_rate", "100%"))
    m = re.search(r"(\d+)", sr)
    if m:
        pct = int(max(78, min(130, round(int(m.group(1)) * mult))))
        vp["speech_rate"] = f"{pct}%"
    ph = od.get("pitch_hint")
    if ph:
        vp["pitch"] = str(ph)


def _apply_persona_emotion_voice_delta(session: "ConversationSession", delta: dict) -> None:
    """Merge persona emotion voice deltas onto the current voice_params (additive on top of frustration)."""
    if not delta:
        return
    vp = session.voice_params
    sr = str(vp.get("speech_rate", "100%"))
    m = re.search(r"(\d+)", sr)
    if m:
        pct = int(m.group(1))
        d = float(delta.get("speech_rate_delta") or 0)
        pct = int(max(78, min(130, round(pct * (1 + d)))))
        vp["speech_rate"] = f"{pct}%"
    rd = int(delta.get("response_delay_ms_delta") or 0)
    vp["response_start_delay_ms"] = max(0, int(vp.get("response_start_delay_ms", 0) or 0) + rd)
    fh = int(vp.get("filler_hesitation_per_min", 3) or 0)
    vp["filler_hesitation_per_min"] = max(0, fh + int(delta.get("hesitation_fillers_delta") or 0))
    if delta.get("pitch_shift") == "high":
        p = str(vp.get("pitch", "+0%"))
        mm = re.search(r"([+-]?\d+)", p)
        if mm:
            base = int(mm.group(1))
            sign = "+" if base + 2 >= 0 else ""
            vp["pitch"] = f"{sign}{base + 2}%"
    if delta.get("volume") == "warm":
        v = str(vp.get("volume", "+0dB"))
        mm = re.search(r"([+-]?\d+)", v)
        if mm:
            base = int(mm.group(1))
            vp["volume"] = f"+{max(0, base + 1)}dB"
    interrupt_ms = delta.get("interrupts_threshold_ms")
    if interrupt_ms and hasattr(session, "_barge_in"):
        frames = max(1, int(interrupt_ms) // 20)
        session._barge_in.BARGE_IN_SPEECH_FRAMES_REQUIRED = frames  # type: ignore[attr-defined]


def _apply_frustration_voice_modulation(session: "ConversationSession", delta: dict) -> None:
    """Merge frustration deltas onto a copy of the baseline voice_params (OCEAN + emotion)."""
    if not delta:
        return
    baseline = getattr(session, "_frustration_voice_baseline", None)
    if baseline is None:
        return
    session.voice_params = copy.deepcopy(baseline)
    vp = session.voice_params
    sr = str(vp.get("speech_rate", "100%"))
    m = re.search(r"(\d+)", sr)
    if m:
        pct = int(m.group(1))
        d = float(delta.get("speech_rate_delta") or 0)
        pct = int(max(78, min(130, round(pct * (1 + d)))))
        vp["speech_rate"] = f"{pct}%"
    rd = int(delta.get("response_delay_ms_delta") or 0)
    vp["response_start_delay_ms"] = max(0, int(vp.get("response_start_delay_ms", 0) or 0) + rd)
    fh = int(vp.get("filler_hesitation_per_min", 3) or 0)
    vp["filler_hesitation_per_min"] = max(0, fh + int(delta.get("hesitation_fillers_delta") or 0))
    if delta.get("pitch_shift") == "high":
        p = str(vp.get("pitch", "+0%"))
        mm = re.search(r"([+-]?\d+)", p)
        if mm:
            base = int(mm.group(1))
            sign = "+" if base + 3 >= 0 else ""
            vp["pitch"] = f"{sign}{base + 3}%"
    if delta.get("volume") == "loud":
        v = str(vp.get("volume", "+0dB"))
        mm = re.search(r"([+-]?\d+)", v)
        if mm:
            base = int(mm.group(1))
            vp["volume"] = f"+{max(base, 0) + 2}dB"


async def _frustration_disengaged_followup(session: "ConversationSession") -> None:
    """Notify client after persona hits DISENGAGED, then end session like a prospect hang-up."""
    from voice.core.audio_output import send_session_end

    try:
        await session.ws.send_json(
            {
                "type": "call_lost",
                "message": "The prospect ended the call due to frustration.",
            }
        )
    except Exception:
        pass
    await asyncio.sleep(2.5)
    try:
        payload = dict(session.to_summary())
        payload["persona_name"] = session.persona.get("name")
        payload["ended_by"] = "prospect"
        payload["reason"] = "frustration_disengaged"
        await send_session_end(session.ws, payload)
    except Exception:
        pass
    from voice.core.session import State

    session.transition(State.ENDED)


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

    raw_tr = (result.transcript or "").strip()
    confidence = float(result.confidence or 0.0)

    if not raw_tr:
        return

    transcript = clean_transcript(raw_tr)
    validator = InputValidator(min_stt_confidence=voice_settings.STT_CONFIDENCE_MIN)
    vr = validator.validate(transcript, stt_confidence=confidence)
    if not vr.is_valid:
        return

    transcript = vr.cleaned_transcript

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
        if emotion in ("frustrated", "rude"):
            await edge_cases.handle_angry_user(session, transcript)
        elif emotion == "impatient":
            # Fast-forward to LLM but add impatience context
            session.history.add_system_note(
                "[User is showing impatience — be more direct and concise]"
            )
            await process_full_utterance(transcript, session)
        elif emotion == "excited":
            # User is buying — add positive signal
            session.history.add_system_note(
                "[User is showing genuine excitement/buying signals — lean in]"
            )
            await process_full_utterance(transcript, session)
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

    disp = getattr(session, "_persona_display_name", None) or session.persona.get("name") or ""
    name_used = persona_first_name_used(str(disp), transcript)

    system_suffix = ""
    emo = getattr(session, "_emotion_state_machine", None)
    prev_emo_id = emo.current_emotion_id if emo is not None else None

    if emo is not None:
        eng = getattr(session, "_frustration_engine", None)
        if eng is not None and eng.state.call_lost:
            session.transition(State.LISTENING)
            return
        emo.process_rep_utterance(
            transcript,
            _sentiment_to_score(session.sentiment),
            persona_name_used=name_used,
        )
        system_suffix = emo.get_current_llm_injection()
        _apply_emotion_tts_overrides(session, emo.get_tts_overrides())
        if eng is not None:
            _apply_frustration_voice_modulation(session, eng.get_voice_modulation_delta())
        if emo.current_emotion_id != prev_emo_id:
            try:
                cp = emo.current_profile
                asyncio.create_task(
                    session.ws.send_json(
                        {
                            "type": "emotion_state_changed",
                            "emotion_id": cp.id,
                            "emotion_label": cp.label,
                            "emotion_category": cp.category,
                            "intensity": emo.display_intensity,
                        }
                    )
                )
            except Exception:
                pass
    else:
        eng = getattr(session, "_frustration_engine", None)
        if eng is not None:
            if eng.state.call_lost:
                session.transition(State.LISTENING)
                return
            _, inj = eng.process_user_turn(transcript, persona_name_used=name_used)
            system_suffix = inj.strip() if inj else ""
            _apply_frustration_voice_modulation(session, eng.get_voice_modulation_delta())

    # ── User emotion detection + persona emotional reaction ───────────────────
    _user_detector = getattr(session, "_user_emotion_detector", None)
    _persona_reactor = getattr(session, "_persona_emotion_reactor", None)
    if _user_detector is not None and _persona_reactor is not None:
        try:
            _user_emo = _user_detector.detect(transcript)
            _persona_emo = _persona_reactor.react(_user_emo)

            # Merge emotion injection on top of frustration injection
            _emo_inj = _persona_emo.injection.strip()
            if _emo_inj:
                system_suffix = system_suffix + "\n\n" + _emo_inj if system_suffix else _emo_inj

            # Apply voice delta from persona emotional state
            _apply_persona_emotion_voice_delta(session, _persona_emo.voice_delta)

            # Push combined emotion update to frontend (non-blocking)
            asyncio.create_task(
                session.ws.send_json(
                    {
                        "type": "emotion_state",
                        "user_emotion": _user_emo.to_dict(),
                        "persona_emotion": _persona_emo.to_dict(),
                    }
                )
            )
            log.info(
                "emotion.turn",
                session_id=session.session_id,
                user_emotion=_user_emo.primary.value,
                persona_state=_persona_emo.state.value,
                user_valence=round(_user_emo.valence, 2),
            )
        except Exception:
            pass  # Emotion must never break the call

    session.transition(State.PROCESSING)
    await send_state(session.ws, State.PROCESSING)

    training_cap = bool(getattr(session, "_compat_training_ws", False))

    # ── Human-like pre-response delay (emotion + utterance shape) ─────────────
    timer = getattr(session, "_response_timer", None) or ResponseTimer()
    emo_id = (
        getattr(session, "_emotion_state_machine", None).current_emotion_id
        if getattr(session, "_emotion_state_machine", None)
        else "cautiously_optimistic"
    )
    wc = len(transcript.split())
    is_q = transcript.strip().endswith("?")
    delay_ms = timer.compute_delay(emo_id, wc, is_q, _sentiment_to_score(session.sentiment))
    if training_cap:
        # Training WebSocket: cap artificial pause + skip thinking sound for snappier replies.
        delay_ms = min(delay_ms, 200)
        if delay_ms > 0:
            await asyncio.sleep(delay_ms / 1000.0)
    else:
        prof = timer.profile_for(emo_id)
        await timer.apply_delay_with_thinking_sound(delay_ms, prof, session.ws)
    extra = int(session.voice_params.get("response_start_delay_ms", 0) or 0)
    if training_cap:
        extra = min(extra, 100)
    if extra > 0:
        await asyncio.sleep(extra / 1000.0)

    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    full_response = ""
    sentence_buffer = ""
    t0 = time.monotonic()
    sentences_spoken = 0

    try:
        async for token in stream_llm(
            session.history.get(),
            session,
            system_prompt_suffix=system_suffix or None,
        ):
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
                    if training_cap:
                        between_ms = min(between_ms, 70)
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

            if eng is not None:
                eng.record_persona_turn(clean_full)
                if eng.state.current_level == FrustrationLevel.DISENGAGED and not getattr(
                    session, "_frustration_call_lost_sent", False
                ):
                    session._frustration_call_lost_sent = True  # type: ignore[attr-defined]
                    eng.state.call_lost = True
                    asyncio.create_task(_frustration_disengaged_followup(session))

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
