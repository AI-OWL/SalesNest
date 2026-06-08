"""
Voice Agent Compatibility Router — /api/voice/agent/ws/{session_id}

Same WebSocket JSON protocol as voiceSessionStore (24 kHz PCM, auth, audio, pickup).

End-to-end with SalesNest training:
- {session_id} = training session UUID (created via POST /api/training/sessions)
- First message: {type: "auth", token: "<jwt>"} (or ?token= on URL for legacy clients)
- JWT validated; session must belong to the user
- Persona loaded from DB (research pipeline persona) or lead fallback / generic — same as legacy voice
- Bot plays the *customer* (buyer/seller/client); user is the real estate professional in training
"""

import asyncio
import base64
import json
import math
import time
from typing import Optional

import numpy as np
import structlog
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.voice.audio.echo_guard import should_drop_as_echo
from app.voice.config import voice_settings
from app.voice.core.latency_metrics import wf_mark_mic_chunk
from app.voice.core.main_loop import handle_utterance
from app.voice.core.session import ConversationSession, State
from app.voice.core.stt_client import close_deepgram_client_for_session
from app.voice.core.vad_engine import VADEngine
from app.voice.emotion.focus_playbooks import focus_playbook_suffix
from app.voice.intelligence.silence_handler import SilenceHandler
from app.voice.memory.conversation_history import ConversationHistory
from app.voice.memory.session_store import register_session, remove_session
from app.voice.persona.prompt_builder import build_system_prompt
from app.voice.persona.voice_selector import get_all_voice_params
from app.voice.scenarios.opening import deliver_opening
from app.voice.training_call_case import (
    normalize_training_case,
    persona_reactor_ocean_adjustment,
    training_case_system_prompt_suffix,
)
from app.voice.training_call_direction import (
    call_direction_system_prompt_suffix,
    normalize_call_direction,
)
from app.voice.training_roleplay import TRAINING_PROSPECT_ROLE_LOCK, client_description_context
from app.voice.ws_adapter import JsonWebSocketAdapter

log = structlog.get_logger(__name__)

router = APIRouter(prefix="/api/voice/agent", tags=["Voice Agent (Human-Parity)"])

CLIENT_SAMPLE_RATE = 24_000
VAD_SAMPLE_RATE = 16_000


def _resample_24k_to_16k(pcm_int16: np.ndarray) -> np.ndarray:
    src_len = len(pcm_int16)
    if src_len == 0:
        return np.array([], dtype=np.int16)
    dst_len = math.ceil(src_len * VAD_SAMPLE_RATE / CLIENT_SAMPLE_RATE)
    src_f = pcm_int16.astype(np.float32)
    indices = np.linspace(0, src_len - 1, dst_len)
    idx_low = np.floor(indices).astype(np.int32)
    idx_high = np.clip(idx_low + 1, 0, src_len - 1)
    frac = (indices - idx_low).astype(np.float32)
    return (src_f[idx_low] * (1 - frac) + src_f[idx_high] * frac).astype(np.int16)


async def _send(ws, payload: dict) -> None:
    try:
        await ws.send_text(json.dumps(payload))
    except Exception:
        pass


async def _wait_for_auth(ws: WebSocket, timeout_sec: float = 45.0) -> Optional[str]:
    """Read messages until {type: auth, token} or timeout."""
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        try:
            remaining = min(8.0, deadline - time.monotonic())
            if remaining <= 0:
                break
            raw = await asyncio.wait_for(ws.receive(), timeout=remaining)
        except asyncio.TimeoutError:
            continue

        if raw.get("type") == "websocket.disconnect":
            return None

        text = raw.get("text") or ""
        if not text:
            continue
        try:
            msg = json.loads(text)
        except json.JSONDecodeError:
            continue
        if msg.get("type") == "auth" and msg.get("token"):
            return str(msg["token"])
    return None


@router.websocket("/ws/{session_id}")
async def voice_agent_websocket(
    ws: WebSocket,
    session_id: str,
    token: Optional[str] = Query(default=None, description="JWT (optional; prefer auth message)"),
    require_pickup: bool = Query(
        default=False,
        description="If true, defer audio + opening until client sends {type:pickup} (ringing flow).",
    ),
):
    await ws.accept()

    from app.features.training.engine import TrainingEngine
    from app.features.training.voice_persona_bridge import (
        persist_voice_transcript_to_db,
        prepare_human_agent_session,
    )

    jwt_token = token
    if not jwt_token:
        jwt_token = await _wait_for_auth(ws)

    if not jwt_token:
        await _send(
            ws,
            {"type": "error", "message": "Authentication required. Send {type:auth, token} first."},
        )
        try:
            await ws.close(code=1008)
        except Exception:
            pass
        return

    prep = await prepare_human_agent_session(session_id, jwt_token, defer_greeting=require_pickup)
    if not prep.get("ok"):
        await _send(ws, {"type": "error", "message": prep.get("error", "Session error")})
        try:
            await ws.close(code=1008)
        except Exception:
            pass
        return

    persona = prep["persona_voice"]
    ocean = prep["ocean"]
    display_name = prep["persona_display_name"]
    defer_greeting = prep["defer_greeting"]

    voice_params = prep.get("voice_params") or get_all_voice_params(ocean)
    adapted_ws = JsonWebSocketAdapter(ws)

    session = ConversationSession(
        ws=adapted_ws,
        persona=persona,
        ocean=ocean,
        voice_params=voice_params,
        session_id=session_id,
        opening_line_override=prep.get("opening_line_override"),
    )
    # One consolidated session_ended from this router's finally (see conversation_closer).
    session._compat_training_ws = True  # type: ignore[attr-defined]
    session._persona_display_name = display_name  # type: ignore[attr-defined]
    session._voice_send_timing = bool(  # type: ignore[attr-defined]
        getattr(voice_settings, "VOICE_SEND_TIMING_TO_CLIENT", False)
    )
    from app.voice.frustration.integration import attach_frustration_engine

    attach_frustration_engine(session, session_metadata=prep.get("session_metadata") or {})
    # Shorter model replies + sentence cap in main_loop — reduces run-on monologue.
    session._llm_max_tokens_override = 110  # type: ignore[attr-defined]
    session.idle_close_sec = float(voice_settings.TRAINING_COMPAT_IDLE_CLOSE_SEC)
    session.silence_handler = SilenceHandler(session)

    meta = prep.get("session_metadata") or {}
    session._call_direction = normalize_call_direction(meta.get("call_direction"))  # type: ignore[attr-defined]
    _tcase = normalize_training_case(meta.get("training_case"))
    session._training_case = _tcase  # type: ignore[attr-defined]

    # ── Universal emotion state machine (wraps frustration engine when present) ─
    from app.voice.emotions.emotion_registry import EMOTION_REGISTRY
    from app.voice.emotions.emotion_state_machine import EmotionStateMachine
    from app.voice.timing.response_timer import ResponseTimer

    _fe = getattr(session, "_frustration_engine", None)
    _init_emo = str(meta.get("base_emotion_id") or "cautiously_optimistic")
    if _init_emo not in EMOTION_REGISTRY:
        _init_emo = "cautiously_optimistic"
    session._emotion_state_machine = EmotionStateMachine(  # type: ignore[attr-defined]
        _init_emo,
        persona_intensity_multiplier=float(meta.get("persona_emotion_intensity", 1.0) or 1.0),
        frustration_engine=_fe,
    )
    session._response_timer = ResponseTimer()  # type: ignore[attr-defined]
    from app.voice.timing.pace_detector import PaceDetector

    session._pace_detector = PaceDetector()  # type: ignore[attr-defined]

    # ── Emotion reactor ────────────────────────────────────────────────────────
    from app.voice.emotion.persona_emotion_reactor import PersonaEmotionReactor
    from app.voice.emotion.user_emotion_detector import UserEmotionDetector

    session._user_emotion_detector = UserEmotionDetector()  # type: ignore[attr-defined]
    _reactor_disc = persona.get("disc_type") or ""
    _reactor_n = float(prep.get("ocean", {}).get("N", 40.0) or 40.0)
    _reactor_a = float(prep.get("ocean", {}).get("A", 55.0) or 55.0)
    _reactor_n, _reactor_a = persona_reactor_ocean_adjustment(_tcase, _reactor_n, _reactor_a)
    session._persona_emotion_reactor = PersonaEmotionReactor(  # type: ignore[attr-defined]
        disc_type=_reactor_disc,
        neuroticism=_reactor_n,
        agreeableness=_reactor_a,
    )

    # ── Optional named emotional arc (advanced) + focus vertical playbook ───────
    _emo_scenario_context = ""
    _emo_scenario_id = meta.get("emotion_scenario_id")
    if _emo_scenario_id:
        from app.voice.emotion.sales_emotion_scenarios import (
            build_scenario_system_context,
            get_emotional_scenario,
        )

        _esc = get_emotional_scenario(str(_emo_scenario_id))
        if _esc:
            _emo_scenario_context = "\n\n" + build_scenario_system_context(_esc)

    _focus = meta.get("focus_area")
    _playbook = focus_playbook_suffix(str(_focus) if _focus else None)

    system_prompt = build_system_prompt(
        persona, voice_params, context=None, training_sales_counterpart=True
    )
    dir_suffix = call_direction_system_prompt_suffix(session._call_direction)  # type: ignore[attr-defined]
    if dir_suffix:
        system_prompt = f"{system_prompt}\n\n{dir_suffix}"
    _case_suffix = training_case_system_prompt_suffix(_tcase)
    if _case_suffix:
        system_prompt = f"{system_prompt}\n\n{_case_suffix}"
    if _playbook:
        system_prompt = f"{system_prompt}{_playbook}"
    if _emo_scenario_context:
        system_prompt = f"{system_prompt}{_emo_scenario_context}"
    system_prompt = f"{system_prompt}\n\n{TRAINING_PROSPECT_ROLE_LOCK}"
    _custom_prompt = str(meta.get("custom_prompt") or "").strip()
    if _custom_prompt:
        system_prompt = f"{system_prompt}\n\n{client_description_context(_custom_prompt)}"
    if session._call_direction == "inbound":  # type: ignore[attr-defined]
        _inb_reason = str(
            meta.get("inbound_reason") or meta.get("scenario_title") or meta.get("title") or ""
        ).strip()
        if _inb_reason:
            system_prompt = (
                f"{system_prompt}\n\n## Why you called (inbound)\n"
                f"You initiated this contact. Consistent motive: {_inb_reason}\n"
                "Open the call aligned with this motive and keep subsequent turns credible."
            )
    _hatch_digest = str(meta.get("hatch_curriculum_digest") or "").strip()
    if _hatch_digest:
        _digest_cap = int(getattr(voice_settings, "TRAINING_HATCH_DIGEST_MAX_CHARS", 4000) or 4000)
        system_prompt = (
            f"{system_prompt}\n\n## What the rep studied (Hatch curriculum — reference only)\n"
            f"{_hatch_digest[:_digest_cap]}\n\n"
            "Use themes, vocabulary, and objections that fit this curriculum. "
            "You are still the **customer** on a live call — test whether they apply what they learned "
            "(discovery, positioning, handling concerns) without lecturing or breaking character."
        )
    session.history = ConversationHistory(
        system_prompt=system_prompt,
        window=max(2, int(getattr(voice_settings, "TRAINING_LLM_HISTORY_WINDOW", 5) or 5)),
    )

    await register_session(session)

    from app.voice.audio.preprocessor import AudioPreprocessor

    _audio_pre = AudioPreprocessor(sample_rate=VAD_SAMPLE_RATE)
    _energy_floor = float(voice_settings.VAD_ENERGY_FLOOR_DBFS)
    _soft_bypass = float(voice_settings.VAD_NOISE_GATE_SOFT_BYPASS_DBFS)

    async def _prewarm_llm() -> None:
        try:
            from app.voice.core.openai_client import get_async_openai_client

            client = get_async_openai_client()
            await client.chat.completions.create(
                model=voice_settings.LLM_MODEL,
                messages=[{"role": "user", "content": "ready"}],
                max_tokens=1,
            )
        except Exception:
            pass

    asyncio.create_task(_prewarm_llm())

    log.info(
        "session.start",
        session_id=session_id,
        persona=display_name,
        ocean=ocean,
        voice=voice_params.get("openai_voice"),
        defer_greeting=defer_greeting,
        protocol="compat_training_persona",
    )

    call_live = not defer_greeting
    opening_started = False
    opening_lock = asyncio.Lock()

    async def _run_opening() -> None:
        nonlocal opening_started
        async with opening_lock:
            if opening_started:
                return
            opening_started = True
        try:
            await deliver_opening(session)
        except Exception:
            log.exception("opening.failed", session_id=session_id)

    async def on_speech_start() -> None:
        if not call_live:
            return
        session.mark_speech_event()
        try:
            await _send(
                ws,
                {
                    "type": "user_speech_started",
                    "message": "Listening — go ahead.",
                },
            )
        except Exception:
            pass

    async def on_speech_end(audio_16k: np.ndarray) -> None:
        if not call_live:
            return
        if session.state in (State.ENDED, State.CLOSING):
            return
        # Drop mic utterances that are almost always speaker bleed right after TTS.
        until = float(getattr(session, "_ignore_mic_until", 0.0))
        if time.monotonic() < until:
            log.debug(
                "vad.drop_post_tts_echo",
                session_id=session_id,
                ms_left=round(max(0.0, until - time.monotonic()) * 1000),
            )
            return
        await handle_utterance(audio_16k, session)

    _sil_ms = int(voice_settings.TRAINING_COMPAT_VAD_SILENCE_MS)
    if getattr(voice_settings, "FAST_TURN_MODE", True):
        _sil_ms = max(int(voice_settings.FAST_TURN_VAD_SILENCE_MS_FLOOR), _sil_ms - 80)
    _grace_ms = int(voice_settings.BARGE_IN_GRACE_MS)
    if getattr(voice_settings, "AGGRESSIVE_BARGE_IN", False):
        _grace_ms = max(260, _grace_ms - 220)

    vad = VADEngine(
        session=session,
        on_speech_start=on_speech_start,
        on_speech_end=on_speech_end,
        vad_threshold=voice_settings.VAD_THRESHOLD,
        silence_ms=_sil_ms,
        grace_ms=_grace_ms,
        max_utterance_sec=voice_settings.VAD_MAX_UTTERANCE_SEC,
    )

    await _send(
        ws,
        {
            "type": "ready",
            "persona_name": display_name,
            "message": "Voice agent ready — speak with your persona",
            "call_direction": getattr(session, "_call_direction", "outbound"),
            "training_case": getattr(session, "_training_case", "typical"),
            "focus_area": meta.get("focus_area"),
        },
    )

    session.transition(State.IDLE)
    opening_task: Optional[asyncio.Task] = None
    max_duration_task: Optional[asyncio.Task] = None

    async def _session_max_duration_watch() -> None:
        cap = float(getattr(voice_settings, "VOICE_SESSION_MAX_DURATION_SEC", 0.0) or 0.0)
        if cap <= 0:
            return
        try:
            await asyncio.sleep(cap)
        except asyncio.CancelledError:
            return
        if session.state in (State.ENDED, State.CLOSING):
            return
        log.info("event.session_max_duration", session_id=session_id, max_sec=cap)
        from app.voice.intelligence.conversation_closer import close_conversation

        await close_conversation(
            session,
            user_initiated=False,
            play_farewell_audio=True,
            idle_timeout=False,
            max_duration_timeout=True,
        )

    def _ensure_max_duration_watch() -> None:
        nonlocal max_duration_task
        if max_duration_task is not None:
            return
        cap = float(getattr(voice_settings, "VOICE_SESSION_MAX_DURATION_SEC", 0.0) or 0.0)
        if cap <= 0:
            return
        session.session_start_ts = time.monotonic()
        max_duration_task = asyncio.create_task(_session_max_duration_watch())

    if call_live:
        opening_task = asyncio.create_task(_run_opening())
        _ensure_max_duration_watch()

    try:
        while session.state != State.ENDED:
            try:
                raw_msg = await asyncio.wait_for(ws.receive(), timeout=30.0)
            except asyncio.TimeoutError:
                await _send(ws, {"type": "pong"})
                continue

            if raw_msg.get("type") == "websocket.disconnect":
                break

            text = raw_msg.get("text", "")
            if not text:
                continue

            try:
                msg = json.loads(text)
            except json.JSONDecodeError:
                continue

            mtype = msg.get("type", "")

            if mtype == "ping":
                await _send(ws, {"type": "pong"})

            elif mtype == "auth":
                pass

            elif mtype == "audio":
                if not call_live:
                    continue
                b64 = msg.get("data", "")
                if b64 and session.state not in (State.ENDED, State.CLOSING):
                    try:
                        wf_mark_mic_chunk(session)
                    except Exception:
                        pass
                    pcm_bytes = base64.b64decode(b64)
                    pcm_24k = np.frombuffer(pcm_bytes, dtype=np.int16)
                    pcm_16k = _resample_24k_to_16k(pcm_24k)
                    if len(pcm_16k) > 0:
                        pcm_b = pcm_16k.tobytes()
                        gated = _audio_pre.apply_noise_gate(pcm_b, threshold_dbfs=_energy_floor)
                        # Training: soft speech / distance mic can sit under the hard gate — still feed VAD.
                        chunk_for_vad = gated
                        if not _audio_pre.is_speech_energy(gated, _energy_floor):
                            if _audio_pre.is_speech_energy(pcm_b, _soft_bypass):
                                chunk_for_vad = pcm_b
                            else:
                                continue
                        if should_drop_as_echo(session, pcm_16k):
                            continue
                        await vad.process_chunk(chunk_for_vad)

            elif mtype == "interrupt":
                # bot_speaking is cleared between streamed sentences, but LLM/TTS may still
                # be running — only gating on bot_speaking drops client interrupts in gaps.
                _llm = getattr(session, "llm_task", None)
                _busy = (
                    session.bot_speaking
                    or session.state in (State.BOT_SPEAKING, State.PROCESSING, State.OPENING)
                    or (_llm is not None and not _llm.done())
                )
                if session.state not in (State.ENDED, State.CLOSING) and _busy:
                    log.info("event.interrupt", session_id=session_id, source="client")
                    session.transition(State.BARGE_IN)
                    await session.cancel_bot_speech()
                    session.transition(State.LISTENING)
                    await _send(ws, {"type": "barge_in"})

            elif mtype == "end":
                from app.voice.intelligence.conversation_closer import close_conversation

                # User hung up: stop TTS/LLM immediately — no second long goodbye (avoids dual audio).
                await close_conversation(
                    session,
                    user_initiated=True,
                    notify_client=False,
                    play_farewell_audio=False,
                )
                break

            elif mtype == "pickup":
                call_live = True
                _ensure_max_duration_watch()
                if not opening_started:
                    opening_task = asyncio.create_task(_run_opening())

    except WebSocketDisconnect:
        log.info("session.ws_disconnect", session_id=session_id)
    except Exception:
        log.exception("session.error", session_id=session_id)
    finally:
        if max_duration_task and not max_duration_task.done():
            max_duration_task.cancel()
        session.silence_handler.stop()
        if opening_task and not opening_task.done():
            opening_task.cancel()
        await session.cancel_bot_speech()
        try:
            await close_deepgram_client_for_session(session)
        except Exception:
            pass

        summary_base = session.to_summary() if hasattr(session, "to_summary") else {}
        duration_wall_sec = int(round(float(summary_base.get("duration_sec", 0) or 0)))

        try:
            msgs = session.history.get()
            persist_voice_transcript_to_db(session_id, msgs)
        except Exception as pe:
            log.warning("transcript.persist_skip", error=str(pe))

        async def _kickoff_scoring() -> None:
            try:
                from app.config import settings
                from app.features.scoring.engine import ScoringEngine

                eng = ScoringEngine(settings.OPENAI_API_KEY)
                await eng.score_session(str(session_id), force=False)
            except Exception as se:
                log.warning("scoring.prewarm_failed", session_id=session_id, error=str(se))

        try:
            asyncio.create_task(_kickoff_scoring())
        except Exception as te:
            log.warning("scoring.task_skip", session_id=session_id, error=str(te))

        try:
            emo_tl = getattr(session, "_emotion_state_machine", None)
            if emo_tl is not None:
                from app.features.training.data import TrainingData

                TrainingData.merge_session_metadata(
                    str(session_id),
                    {"emotion_timeline": emo_tl.get_timeline()},
                )
        except Exception as me:
            log.warning("emotion_timeline.persist_skip", error=str(me))

        try:
            eng = getattr(session, "_frustration_engine", None)
            if eng is not None:
                from app.features.training.frustration_persist import persist_frustration_summary

                persist_frustration_summary(session_id, eng.get_summary_for_report())
        except Exception as fe:
            log.warning("frustration.persist_skip", error=str(fe))

        # Start report-card generation as soon as transcript (+ frustration) are persisted,
        # before marking complete — runs in parallel while the client shows transition + feedback.
        try:
            from app.features.feedback.background import schedule_report_card_generation

            schedule_report_card_generation(str(session_id))
        except Exception as re:
            log.warning("report_card.schedule_skip", session_id=session_id, error=str(re))

        # Mark training session as completed so downstream reports/grades pipelines
        # include this voice call in the same way as legacy flows.
        try:
            await TrainingEngine(token=jwt_token).complete_session(
                session_id,
                duration_seconds=duration_wall_sec if duration_wall_sec > 0 else None,
            )
        except Exception as ce:
            log.warning("session.complete_skip", session_id=session_id, error=str(ce))

        summary = dict(summary_base)
        summary["persona_name"] = display_name
        try:
            await _send(ws, {"type": "session_ended", "data": summary})
        except Exception:
            pass

        await remove_session(session_id)
        log.info(
            "session.end",
            session_id=session_id,
            turns=session.turn_count,
            duration_sec=summary.get("duration_sec"),
        )
