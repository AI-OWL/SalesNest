"""
Main Conversation Loop — Full orchestration.

Hot path: audio → STT → classify → sentiment → LLM → TTS

Key behaviours:
- Sentence-level streaming (first audio as soon as LLM + TTS allow)
- Barge-in checked on every token
- Tiny capped pre-LLM delay (snappy turns; full emotion delay would add seconds)
- Never calls LLM for backchannels, noise, thinking fillers
"""

from __future__ import annotations

import asyncio
import copy
import re
import time
from dataclasses import dataclass
from typing import TYPE_CHECKING, Optional

# Cap streamed TTS chunks per LLM turn on training WS (clause-level flush counts as a chunk).
_TRAINING_MAX_TTS_CHUNKS_PER_TURN = 10

import numpy as np
import structlog

from app.voice.audio.input_validator import InputValidator
from app.voice.audio.stt_filter import should_reject_transcript_strict
from app.voice.audio.transcript_cleaner import clean_transcript
from app.voice.audio.utterance_completeness import UtteranceCompletenessChecker
from app.voice.config import voice_settings
from app.voice.conversation_phase import get_phase, get_phase_config
from app.voice.core.audio_output import send_response_complete, send_state, send_transcript
from app.voice.core.latency_metrics import (
    clear_pipeline_ms,
    collect_pipeline_ms,
    log_turn_latency_breakdown,
    reset_turn_latency,
    wf_mark_classifier_done,
    wf_mark_first_sentence_boundary,
    wf_mark_first_tts_request,
    wf_mark_ingest_enter,
    wf_mark_llm_first_token,
    wf_mark_llm_stream_start,
    wf_mark_playback_complete,
    wf_mark_stt_final,
    wf_mark_stt_partial_proxy,
)
from app.voice.core.llm_client import (
    detect_sentence_boundary,
    detect_training_stream_flush,
    stream_llm,
)
from app.voice.core.session import State
from app.voice.core.stt_client import DeepgramSTTClient, STTException, STTResult
from app.voice.core.tts_engine import TTSEngine
from app.voice.frustration.integration import persona_first_name_used
from app.voice.frustration.models import FrustrationLevel
from app.voice.intelligence.conversation_closer import close_conversation
from app.voice.intelligence.sentiment_tracker import SentimentTracker
from app.voice.intelligence.utterance_classifier import ClassificationType, UtteranceClassifier
from app.voice.persona.customer_realism import build_system_suffix as realism_suffix
from app.voice.persona.customer_realism import update_from_turn as realism_update_from_turn
from app.voice.persona.ssml_builder import normalise_for_tts
from app.voice.persona.staged_ack import (
    build_prompt_ack_suffix,
    pick_tts_ack_line,
    should_inject_prompt_ack,
)
from app.voice.pipeline_log import voice_pipeline
from app.voice.scenarios import backchannel as backchannel_mod
from app.voice.scenarios import edge_cases, error_recovery
from app.voice.timing.response_timer import ResponseTimer

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession

log = structlog.get_logger(__name__)


def _voice_timing_elapsed_ms(session: "ConversationSession") -> int:
    t0 = getattr(session, "_voice_handle_perf_t0", None)
    if t0 is None:
        return -1
    return int((time.perf_counter() - t0) * 1000)


def _voice_timing_log(event: str, session: "ConversationSession", **extra: object) -> None:
    """Structlog + stdout; elapsed_ms from handle_utterance start (perf_counter)."""
    elapsed_ms = _voice_timing_elapsed_ms(session)
    log.info(event, session_id=session.session_id, elapsed_ms=elapsed_ms, **extra)
    if extra:
        print(f"[{event}] session_id={session.session_id} elapsed_ms={elapsed_ms} {extra}")
    else:
        print(f"[{event}] session_id={session.session_id} elapsed_ms={elapsed_ms}")


@dataclass
class _PendingGeneration:
    """Return from ingest phase; LLM/TTS runs under generation_lock outside utterance_lock."""

    transcript: str
    topic_change: bool = False
    utterance_duration_sec: float | None = None


_classifier = UtteranceClassifier()
_COMPLETENESS = UtteranceCompletenessChecker()
_COMPAT_GREETING_RE = re.compile(
    r"^(?:hi|hello|hey|yo|hi there|hello there|hey there|good morning|good afternoon|good evening)[.!?]*$",
    re.IGNORECASE,
)


def _is_short_compat_greeting(text: str) -> bool:
    t = re.sub(r"\s+", " ", (text or "").strip())
    return bool(_COMPAT_GREETING_RE.match(t))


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
    from app.voice.core.audio_output import send_session_end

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
    from app.voice.core.session import State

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
    Ingest (STT → classify) holds utterance_lock briefly; LLM/TTS holds generation_lock so the
    next user utterance can run STT while the prior reply plays, and cancel_bot_speech can preempt.
    """
    if session.state in (State.ENDED, State.CLOSING):
        return
    session._voice_handle_perf_t0 = time.perf_counter()  # type: ignore[attr-defined]
    session._voice_timing_llm_logged = False  # type: ignore[attr-defined]
    session._voice_timing_tts_logged = False  # type: ignore[attr-defined]
    try:
        session._voice_turn_t0 = time.monotonic()  # type: ignore[attr-defined]
        _voice_timing_log(
            "timing.utterance_received",
            session,
            audio_samples=len(audio_np),
            audio_duration_ms=int(len(audio_np) / 16_000 * 1000),
            state=str(session.state),
        )
        voice_pipeline(
            session.session_id,
            "utterance_received",
            audio_samples=len(audio_np),
            audio_duration_ms=int(len(audio_np) / 16_000 * 1000),
            state=str(session.state),
        )
        try:
            wf_mark_ingest_enter(session)
        except Exception:
            pass
        _ing0 = time.monotonic()
        async with session.utterance_lock:
            pending = await _handle_utterance_ingest(audio_np, session)
        session._pipeline_ingest_ms = int((time.monotonic() - _ing0) * 1000)  # type: ignore[attr-defined]
        if pending is None:
            voice_pipeline(
                session.session_id, "ingest_no_generation", ingest_ms=session._pipeline_ingest_ms
            )
            clear_pipeline_ms(session)
            if getattr(session, "_compat_training_ws", False):
                try:
                    await session.ws.send_json({"type": "voice_listen_resume"})
                except Exception:
                    pass
            return
        # Only preempt when something is actually running. Unconditional cancel_bot_speech()
        # could cancel the same turn / clear state paths the opening just finished and led to mute.
        _lt = getattr(session, "llm_task", None)
        _tt = getattr(session, "tts_task", None)
        _busy = (
            session.bot_speaking
            or session.state
            in (State.BOT_SPEAKING, State.PROCESSING, State.OPENING, State.BARGE_IN)
            or (_lt is not None and not _lt.done())
            or (_tt is not None and not _tt.done())
        )
        if _busy:
            await session.cancel_bot_speech()
        try:
            _lk0 = time.monotonic()
            async with session.generation_lock:
                session._pipeline_gen_lock_wait_ms = int(  # type: ignore[attr-defined]
                    (time.monotonic() - _lk0) * 1000
                )
                voice_pipeline(
                    session.session_id,
                    "generation_start",
                    transcript_preview=(pending.transcript or "")[:120],
                    gen_lock_wait_ms=session._pipeline_gen_lock_wait_ms,
                )
                turn_timeout_sec = max(
                    5.0,
                    float(getattr(voice_settings, "VOICE_TURN_TIMEOUT_SEC", 24.0) or 24.0),
                )
                await asyncio.wait_for(
                    process_full_utterance(
                        pending.transcript,
                        session,
                        topic_change=pending.topic_change,
                        utterance_duration_sec=pending.utterance_duration_sec,
                    ),
                    timeout=turn_timeout_sec,
                )
        except asyncio.TimeoutError:
            clear_pipeline_ms(session)
            log.warning(
                "turn.timeout",
                session_id=session.session_id,
                timeout_sec=float(getattr(voice_settings, "VOICE_TURN_TIMEOUT_SEC", 24.0) or 24.0),
            )
            await session.cancel_bot_speech()
            session.transition(State.LISTENING)
            await send_state(session.ws, State.LISTENING)
            await send_response_complete(session.ws)
            try:
                await session.ws.send_json(
                    {
                        "type": "error",
                        "message": "Response timed out. Please try that once more.",
                    }
                )
            except Exception:
                pass
            if getattr(session, "_compat_training_ws", False):
                try:
                    await session.ws.send_json({"type": "voice_listen_resume"})
                except Exception:
                    pass
        except asyncio.CancelledError:
            clear_pipeline_ms(session)
            raise
        except Exception as exc:
            clear_pipeline_ms(session)
            log.exception(
                "turn.process_failed",
                session_id=session.session_id,
                error=str(exc),
            )
            try:
                await session.ws.send_json(
                    {
                        "type": "error",
                        "message": "Voice reply failed. Please try again or reconnect.",
                    }
                )
            except Exception:
                pass
    finally:
        for _attr in (
            "_voice_handle_perf_t0",
            "_voice_timing_llm_logged",
            "_voice_timing_tts_logged",
        ):
            try:
                delattr(session, _attr)
            except AttributeError:
                pass


async def _handle_utterance_ingest(
    audio_np: np.ndarray, session: "ConversationSession"
) -> Optional[_PendingGeneration]:
    if session.state in (State.ENDED, State.CLOSING):
        return None
    session.silence_handler.reset()
    utterance_duration_sec = float(len(audio_np)) / 16000.0

    # ── Audio quality gates ────────────────────────────────────────────────────
    if edge_cases.is_silence_or_noise(audio_np):
        return None

    if edge_cases.is_poor_quality(audio_np):
        await edge_cases.handle_poor_audio_quality(session)
        return None

    if edge_cases.is_too_quiet(audio_np):
        await edge_cases.handle_quiet_speech(session)
        return None

    audio_np = _boost_quiet_utterance(audio_np)

    # ── Emotion analysis (skipped on training WS so STT starts immediately — was blocking the hot path)
    if not getattr(session, "_compat_training_ws", False):
        try:
            import time as _time

            from app.features.emotion.routes import store_emotion_frame
            from app.voice.emotion.analyzer import analyze_chunk

            _ts_ms = int(_time.time() * 1000) - int(
                getattr(session, "_start_ts", _time.time()) * 1000
            )
            _emotion = analyze_chunk(audio_np, session.session_id, max(0, _ts_ms))
            store_emotion_frame(session.session_id, _emotion)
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
    # Training: global English (`en`) tends to generalize better across accents than a locale
    # like en-US; production sessions keep the configured locale.
    _stt_lang = "en" if getattr(session, "_compat_training_ws", False) else session.stt_language
    reuse: DeepgramSTTClient | None = getattr(session, "_deepgram_stt_reuse", None)
    if reuse is not None and (
        getattr(reuse, "language", None) != _stt_lang
        or int(getattr(reuse, "sample_rate", 0) or 0) != 16_000
    ):
        try:
            await reuse.close()
        except Exception:
            pass
        session._deepgram_stt_reuse = None  # type: ignore[attr-defined]
        reuse = None
    if reuse is None:
        reuse = DeepgramSTTClient(
            api_key=voice_settings.DEEPGRAM_API_KEY,
            language=_stt_lang,
            sample_rate=16_000,
        )
        session._deepgram_stt_reuse = reuse  # type: ignore[attr-defined]
    stt = reuse
    _stt0 = time.monotonic()
    try:
        result: STTResult = await stt.transcribe(
            audio_np,
            session_id=str(session.session_id),
            realtime_mode=bool(getattr(session, "_compat_training_ws", False)),
        )
    except STTException:
        await error_recovery.handle_stt_failure(session)
        return None

    if getattr(session, "_voice_handle_perf_t0", None) is not None:
        _voice_timing_log(
            "timing.stt_done",
            session,
            provider=getattr(result, "provider", "unknown"),
            transcript_chars=len((result.transcript or "").strip()),
        )

    session._pipeline_stt_ms = int((time.monotonic() - _stt0) * 1000)  # type: ignore[attr-defined]
    try:
        wf_mark_stt_partial_proxy(session, getattr(result, "http_ttfb_ms", None))
        wf_mark_stt_final(session)
    except Exception:
        pass

    voice_pipeline(
        session.session_id,
        "stt_result",
        provider=getattr(result, "provider", "unknown"),
        stt_ms=session._pipeline_stt_ms,
        confidence=round(float(result.confidence or 0.0), 3),
        transcript_preview=(result.transcript or "")[:100],
    )

    raw_tr = (result.transcript or "").strip()
    confidence = float(result.confidence or 0.0)

    if not raw_tr:
        voice_pipeline(session.session_id, "ingest_drop", reason="empty_stt_transcript")
        return None

    _compat = bool(getattr(session, "_compat_training_ws", False))
    # Training: keep the user's words as STT returned them (grading / trust). Light whitespace only.
    if _compat:
        transcript = re.sub(r"\s+", " ", raw_tr).strip()
    else:
        transcript = clean_transcript(raw_tr)
    if _compat:
        _min_conf = 0.33 if voice_settings.STT_ACCENT_FRIENDLY else 0.41
    else:
        base = float(voice_settings.STT_CONFIDENCE_MIN)
        _min_conf = min(base, 0.64) if voice_settings.STT_ACCENT_FRIENDLY else base
    validator = InputValidator(min_stt_confidence=_min_conf, compat_training=_compat)
    vr = validator.validate(transcript, stt_confidence=confidence)
    if not vr.is_valid:
        voice_pipeline(
            session.session_id,
            "ingest_drop",
            reason="validator_reject",
            detail=vr.rejection_reason,
        )
        return None

    transcript = vr.cleaned_transcript

    merged = (getattr(session, "_pending_user_transcript", "") + " " + transcript).strip()
    stt_dur_ms = int(getattr(result, "duration_ms", 0) or 0)
    if stt_dur_ms <= 0:
        stt_dur_ms = int(len(audio_np) / 16_000 * 1000)
    trailing_ms = int(voice_settings.VAD_SILENCE_MS)
    ok_merge, merge_reason = _COMPLETENESS.is_complete(
        merged,
        trailing_silence_ms=trailing_ms,
        utterance_duration_ms=stt_dur_ms,
    )
    # Training WS: keep normal completeness gating (prevents mid-thought filler cutoffs),
    # but allow very short greetings to flush immediately.
    if _compat and _is_short_compat_greeting(merged):
        ok_merge = True
        merge_reason = "compat_short_greeting"
    force_flush = len(merged) > 1400 or getattr(session, "_consecutive_incomplete_turns", 0) >= 6
    if not ok_merge and not force_flush:
        session._pending_user_transcript = merged
        session._consecutive_incomplete_turns = (
            getattr(session, "_consecutive_incomplete_turns", 0) + 1
        )
        log.info(
            "utterance.await_continuation",
            reason=merge_reason,
            session_id=session.session_id,
        )
        return None
    if force_flush and not ok_merge:
        log.info(
            "utterance.forced_flush",
            reason=merge_reason,
            session_id=session.session_id,
        )

    strict_reject, strict_reason = should_reject_transcript_strict(merged)
    if strict_reject:
        session._pending_user_transcript = ""
        session._consecutive_incomplete_turns = 0
        log.debug(
            "stt.filtered_strict",
            reason=strict_reason,
            session_id=session.session_id,
        )
        return None

    session._pending_user_transcript = ""
    session._consecutive_incomplete_turns = 0
    transcript = merged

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
    try:
        wf_mark_classifier_done(session)
    except Exception:
        pass

    # ── Route ───────────────────────────────────────────────────────────────────
    ctype = classification.type

    if ctype == ClassificationType.NOISE_ONLY:
        return None

    elif ctype == ClassificationType.LOW_CONFIDENCE:
        await error_recovery.handle_low_confidence(session)
        return None

    elif ctype == ClassificationType.BACKCHANNEL:
        await backchannel_mod.acknowledge(session)
        return None  # do NOT start new LLM turn

    elif ctype == ClassificationType.THINKING_FILLER:
        session.silence_handler.extend_grace(5.0)
        return None

    elif ctype == ClassificationType.FAREWELL:
        await close_conversation(session, user_initiated=True)
        return None

    elif ctype == ClassificationType.REPEAT_REQUEST:
        await edge_cases.handle_repeated_question(session, transcript)
        return None

    elif ctype == ClassificationType.EMOTIONAL_OUTBURST:
        emotion = classification.emotion or session.sentiment
        if emotion in ("frustrated", "rude"):
            await edge_cases.handle_angry_user(session, transcript)
            return None
        elif emotion == "impatient":
            # Fast-forward to LLM but add impatience context
            session.history.add_system_note(
                "[User is showing impatience — be more direct and concise]"
            )
            return _PendingGeneration(
                transcript=transcript, utterance_duration_sec=utterance_duration_sec
            )
        elif emotion == "excited":
            # User is buying — add positive signal
            session.history.add_system_note(
                "[User is showing genuine excitement/buying signals — lean in]"
            )
            return _PendingGeneration(
                transcript=transcript, utterance_duration_sec=utterance_duration_sec
            )
        elif emotion == "confused":
            await edge_cases.handle_confused_user(session, transcript)
            return None
        else:
            return _PendingGeneration(
                transcript=transcript, utterance_duration_sec=utterance_duration_sec
            )

    elif ctype == ClassificationType.TOPIC_CHANGE:
        # Topic change: add a pivot signal to context then process normally
        session.history.add_user(f"[Topic change] {transcript}")
        return _PendingGeneration(
            transcript=transcript,
            topic_change=True,
            utterance_duration_sec=utterance_duration_sec,
        )

    else:  # FULL_UTTERANCE
        return _PendingGeneration(
            transcript=transcript, utterance_duration_sec=utterance_duration_sec
        )


async def process_full_utterance(
    transcript: str,
    session: "ConversationSession",
    topic_change: bool = False,
    *,
    utterance_duration_sec: float | None = None,
) -> None:
    """
    LLM → TTS pipeline for a real user message.
    Sentence-level streaming: first sentence sent to TTS as soon as it's complete.
    """
    training_cap = bool(getattr(session, "_compat_training_ws", False))
    _lat = bool(getattr(voice_settings, "VOICE_LATENCY_OPTIMIZED", True)) and training_cap

    if topic_change:
        session.history.add_user(transcript)
    else:
        session.history.add_user(transcript)

    try:
        realism_update_from_turn(session, transcript, str(getattr(session, "sentiment", "neutral")))
    except Exception:
        pass

    _elapsed_sec = time.monotonic() - session.session_start_ts
    pd = getattr(session, "_pace_detector", None)
    if pd is not None and utterance_duration_sec is not None:
        pd.record_turn(float(utterance_duration_sec))

    _orig_tok_override = getattr(session, "_llm_max_tokens_override", None)
    if pd is not None:
        base_cap = int(
            _orig_tok_override if _orig_tok_override is not None else voice_settings.LLM_MAX_TOKENS
        )
        session._llm_max_tokens_override = pd.suggested_max_tokens(base_cap)  # type: ignore[attr-defined]

    disp = getattr(session, "_persona_display_name", None) or session.persona.get("name") or ""
    name_used = persona_first_name_used(str(disp), transcript)

    system_suffix = ""
    emo = getattr(session, "_emotion_state_machine", None)
    prev_emo_id = emo.current_emotion_id if emo is not None else None
    eng = getattr(session, "_frustration_engine", None)

    # Isolate customer role: refuse mid-call "act as sales rep" jailbreaks.
    try:
        from app.voice.persona.role_isolation import (
            ROLE_SWAP_REFUSAL_REMINDER,
            detects_role_swap_attempt,
        )

        if detects_role_swap_attempt(transcript):
            system_suffix = ROLE_SWAP_REFUSAL_REMINDER
            log.info(
                "role_swap_attempt_blocked",
                session_id=session.session_id,
                text=(transcript or "")[:160],
            )
    except Exception:
        pass

    if emo is not None:
        if eng is not None and eng.state.call_lost:
            session.transition(State.LISTENING)
            session._llm_max_tokens_override = _orig_tok_override  # type: ignore[attr-defined]
            return
        emo.process_rep_utterance(
            transcript,
            _sentiment_to_score(session.sentiment),
            persona_name_used=name_used,
            elapsed_seconds=_elapsed_sec,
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
        if eng is not None:
            if eng.state.call_lost:
                session.transition(State.LISTENING)
                session._llm_max_tokens_override = _orig_tok_override  # type: ignore[attr-defined]
                return
            _, inj = eng.process_user_turn(
                transcript, persona_name_used=name_used, call_elapsed_sec=_elapsed_sec
            )
            system_suffix = inj.strip() if inj else ""
            _apply_frustration_voice_modulation(session, eng.get_voice_modulation_delta())

    # ── User emotion detection + persona emotional reaction ───────────────────
    _user_detector = getattr(session, "_user_emotion_detector", None)
    _persona_reactor = getattr(session, "_persona_emotion_reactor", None)
    if not _lat and _user_detector is not None and _persona_reactor is not None:
        try:
            _user_emo = _user_detector.detect(transcript)
            _persona_emo = _persona_reactor.react(_user_emo)

            _emo_inj = _persona_emo.injection.strip()
            if _emo_inj:
                system_suffix = system_suffix + "\n\n" + _emo_inj if system_suffix else _emo_inj

            _apply_persona_emotion_voice_delta(session, _persona_emo.voice_delta)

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
            pass

    if voice_settings.CUSTOMER_REALISM_LAYER_ENABLED and not _lat:
        try:
            system_suffix = (system_suffix + realism_suffix(session)).strip()
        except Exception:
            pass
    if not _lat:
        try:
            if should_inject_prompt_ack(session, transcript):
                system_suffix = (
                    system_suffix + build_prompt_ack_suffix(session, transcript)
                ).strip()
        except Exception:
            pass

    _suf_cap = int(getattr(voice_settings, "VOICE_TRAINING_SUFFIX_MAX_CHARS", 0) or 0)
    if training_cap and _lat and _suf_cap > 0 and len(system_suffix) > _suf_cap:
        system_suffix = (
            system_suffix[:_suf_cap].rstrip()
            + "\n\n[Persona cues truncated for latency — stay in character; short spoken lines.]"
        )

    session.transition(State.PROCESSING)
    await send_state(session.ws, State.PROCESSING)
    if training_cap:
        try:
            await session.ws.send_json({"type": "agent_processing"})
        except Exception:
            pass

    timer = getattr(session, "_response_timer", None) or ResponseTimer()
    emo_id = (
        getattr(session, "_emotion_state_machine", None).current_emotion_id
        if getattr(session, "_emotion_state_machine", None)
        else "cautiously_optimistic"
    )
    wc = len(transcript.split())
    is_q = transcript.strip().endswith("?")
    if training_cap:
        delay_ms = 0
        extra = 0
    else:
        delay_ms = timer.compute_delay(emo_id, wc, is_q, _sentiment_to_score(session.sentiment))
        delay_ms = min(delay_ms, voice_settings.VOICE_PRE_RESPONSE_DELAY_CAP_MS)
        pconf = get_phase_config(_elapsed_sec)
        if getattr(voice_settings, "VOICE_ENABLE_PHASE_MIN_WAIT", False):
            # Optional: adds 600–1200ms min wait by call phase (human-like but slow).
            delay_ms = max(delay_ms, pconf.min_wait_after_rep_ms)
        if pd is not None:
            delay_ms = max(delay_ms, pd.min_wait_ms_floor())
        voice_pipeline(
            session.session_id,
            "pre_llm_delay",
            delay_ms=delay_ms,
            call_phase=str(get_phase(_elapsed_sec)),
            phase_min_wait_enabled=bool(
                getattr(voice_settings, "VOICE_ENABLE_PHASE_MIN_WAIT", False)
            ),
        )
        if delay_ms > 0:
            await asyncio.sleep(delay_ms / 1000.0)
        extra = int(session.voice_params.get("response_start_delay_ms", 0) or 0)
        extra = min(extra, voice_settings.VOICE_EXTRA_START_DELAY_CAP_MS)
        voice_pipeline(session.session_id, "pre_llm_extra_voice_params_ms", extra_ms=extra)
        if extra > 0:
            await asyncio.sleep(extra / 1000.0)

    voice_pipeline(session.session_id, "llm_stream_begin", transcript_words=wc)
    tts = TTSEngine(provider=voice_settings.TTS_PROVIDER)
    if str(getattr(voice_settings, "STAGED_ACK_MODE", "prompt") or "prompt") == "tts":
        try:
            _ack_line = pick_tts_ack_line(session, transcript)
        except Exception:
            _ack_line = None
        if _ack_line and session.state not in (State.BARGE_IN, State.ENDED):
            try:
                wf_mark_first_tts_request(session)
            except Exception:
                pass
            session.transition(State.BOT_SPEAKING)
            await send_state(session.ws, State.BOT_SPEAKING)
            session.mark_bot_speech_start()
            asyncio.create_task(_clear_grace(session))
            try:
                await tts.stream_sentence(_ack_line, session, sentence_index=-1)
            except asyncio.CancelledError:
                raise
            except Exception:
                pass
            session.bot_speaking = False
            session.transition(State.PROCESSING)
            await send_state(session.ws, State.PROCESSING)

    full_response = ""
    sentence_buffer = ""
    t0 = time.monotonic()
    stream_t0 = time.monotonic()
    _v0 = getattr(session, "_voice_turn_t0", None)
    if _v0 is not None:
        session._pipeline_pre_stream_ms = int((stream_t0 - float(_v0)) * 1000)  # type: ignore[attr-defined]
    reset_turn_latency(session, stream_t0)
    sentences_spoken = 0
    pending_tts: asyncio.Task | None = None
    _first_llm_token_pending = True
    _first_boundary_marked = False
    _first_tts_request_marked = False

    try:
        wf_mark_llm_stream_start(session)
    except Exception:
        pass

    _llm_task_ref = asyncio.current_task()
    session.llm_task = _llm_task_ref  # type: ignore[assignment]
    try:
        _flush_min = (
            int(voice_settings.FAST_TURN_FLUSH_MIN_CHARS) if voice_settings.FAST_TURN_MODE else 32
        )
        _flush_max = (
            int(voice_settings.FAST_TURN_FLUSH_MAX_CHARS) if voice_settings.FAST_TURN_MODE else 96
        )
        async for token in stream_llm(
            session.history.get(),
            session,
            system_prompt_suffix=system_suffix or None,
        ):
            if _first_llm_token_pending:
                session._metric_llm_first_token_ms = int(  # type: ignore[attr-defined]
                    (time.monotonic() - stream_t0) * 1000
                )
                try:
                    wf_mark_llm_first_token(session)
                except Exception:
                    pass
                if getattr(session, "_voice_handle_perf_t0", None) is not None and not getattr(
                    session, "_voice_timing_llm_logged", False
                ):
                    _voice_timing_log("timing.llm_first_token", session)
                    session._voice_timing_llm_logged = True  # type: ignore[attr-defined]
                _first_llm_token_pending = False

            if session.state == State.BARGE_IN:
                break

            sentence_buffer += token
            full_response += token

            boundary = detect_sentence_boundary(sentence_buffer, min_len=5 if training_cap else 6)
            if boundary == 0 and training_cap:
                boundary = detect_training_stream_flush(
                    sentence_buffer, min_chars=_flush_min, max_chars=_flush_max
                )
            if boundary > 0:
                sentence = sentence_buffer[:boundary].strip()
                sentence_buffer = sentence_buffer[boundary:].strip()

                if sentence:
                    if not _first_boundary_marked:
                        try:
                            wf_mark_first_sentence_boundary(session)
                        except Exception:
                            pass
                        _first_boundary_marked = True
                    clean = normalise_for_tts(sentence)
                    if pending_tts is not None:
                        try:
                            await pending_tts
                        except asyncio.CancelledError:
                            pass
                        pending_tts = None
                        session.bot_speaking = False

                    between_ms = int(
                        session.voice_params.get("between_sentence_pause_ms", 120) or 0
                    )
                    between_ms = min(between_ms, voice_settings.VOICE_BETWEEN_SENTENCE_PAUSE_CAP_MS)
                    if sentences_spoken > 0:
                        await asyncio.sleep(between_ms / 1000.0)

                    if not session.transition(State.BOT_SPEAKING):
                        pass
                    await send_state(session.ws, State.BOT_SPEAKING)
                    session.mark_bot_speech_start()

                    asyncio.create_task(_clear_grace(session))

                    if not _first_tts_request_marked:
                        try:
                            wf_mark_first_tts_request(session)
                        except Exception:
                            pass
                        _first_tts_request_marked = True
                    pending_tts = asyncio.create_task(
                        tts.stream_sentence(clean, session, sentence_index=sentences_spoken)
                    )
                    session.tts_task = pending_tts
                    sentences_spoken += 1

                    if session.state == State.BARGE_IN:
                        break

                    if training_cap and sentences_spoken >= _TRAINING_MAX_TTS_CHUNKS_PER_TURN:
                        log.info(
                            "turn.training_tts_chunk_cap",
                            session_id=session.session_id,
                            chunks=sentences_spoken,
                        )
                        break

        if pending_tts is not None:
            try:
                await pending_tts
            except asyncio.CancelledError:
                pass
            pending_tts = None
            session.bot_speaking = False

        if (
            sentence_buffer.strip()
            and session.state not in (State.BARGE_IN, State.ENDED)
            and not (training_cap and sentences_spoken >= _TRAINING_MAX_TTS_CHUNKS_PER_TURN)
        ):
            clean = normalise_for_tts(sentence_buffer.strip())
            session.transition(State.BOT_SPEAKING)
            await send_state(session.ws, State.BOT_SPEAKING)
            session.mark_bot_speech_start()
            asyncio.create_task(_clear_grace(session))
            if not _first_tts_request_marked:
                try:
                    wf_mark_first_tts_request(session)
                except Exception:
                    pass
                _first_tts_request_marked = True
            session.tts_task = asyncio.create_task(
                tts.stream_sentence(clean, session, sentence_index=sentences_spoken)
            )
            await session.tts_task
            session.bot_speaking = False

    except asyncio.CancelledError:
        log.info("event.barge_in", session_id=session.session_id, reason="cancelled")
        raise

    finally:
        if getattr(session, "llm_task", None) is _llm_task_ref:
            session.llm_task = None  # type: ignore[assignment]
        session._llm_max_tokens_override = _orig_tok_override  # type: ignore[attr-defined]
        if full_response.strip():
            clean_full = normalise_for_tts(full_response.strip())
            session.history.add_assistant(clean_full)
            session.last_bot_text = clean_full
            session.turn_count += 1

            await send_transcript(session.ws, clean_full, role="assistant")
            _wall_ms = int((time.monotonic() - t0) * 1000)
            _llm_ft = getattr(session, "_metric_llm_first_token_ms", None)
            log.info(
                "turn.complete",
                session_id=session.session_id,
                turn=session.turn_count,
                duration_ms=_wall_ms,
                llm_first_token_ms=_llm_ft,
            )
            if getattr(session, "_voice_send_timing", False):
                try:
                    _pipe = collect_pipeline_ms(session)
                    await session.ws.send_json(
                        {
                            "type": "timing",
                            "turn": session.turn_count,
                            "turn_wall_ms": _wall_ms,
                            "llm_first_token_ms": _llm_ft,
                            "first_tts_after_stream_ms": getattr(
                                session, "_latency_first_tts_byte_offset_ms", None
                            ),
                            "pipeline_ms": _pipe,
                        }
                    )
                except Exception:
                    pass
            try:
                wf_mark_playback_complete(session)
            except Exception:
                pass
            log_turn_latency_breakdown(
                session,
                turn=session.turn_count,
                turn_wall_ms=_wall_ms,
                llm_first_token_ms=_llm_ft,
            )

            if eng is not None:
                eng.record_persona_turn(clean_full)
                if eng.state.current_level == FrustrationLevel.DISENGAGED and not getattr(
                    session, "_frustration_call_lost_sent", False
                ):
                    session._frustration_call_lost_sent = True  # type: ignore[attr-defined]
                    eng.state.call_lost = True
                    asyncio.create_task(_frustration_disengaged_followup(session))

        else:
            clear_pipeline_ms(session)

        session.transition(State.LISTENING)
        await send_response_complete(session.ws)
        session.silence_handler.reset()
        if getattr(session, "_compat_training_ws", False):
            _gate = float(getattr(voice_settings, "VOICE_POST_TTS_MIC_IGNORE_SEC", 0.38))
            _now = time.monotonic()
            session._ignore_mic_until = max(
                getattr(session, "_ignore_mic_until", 0.0),
                _now + _gate,
            )
            if getattr(voice_settings, "PLAYBACK_AWARE_VAD", False):
                session._playback_aware_until = max(  # type: ignore[attr-defined]
                    float(getattr(session, "_playback_aware_until", 0.0) or 0.0),
                    float(session._ignore_mic_until)
                    + float(getattr(voice_settings, "PLAYBACK_AWARE_VAD_EXTRA_SEC", 0.35) or 0.0),
                )


async def _clear_grace(session: "ConversationSession") -> None:
    """Clear barge-in grace window after configured delay."""
    await asyncio.sleep(voice_settings.BARGE_IN_GRACE_MS / 1000.0)
    session.clear_barge_in_grace()
