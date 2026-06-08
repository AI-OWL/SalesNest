"""
Voice Router — FastAPI WebSocket endpoint for the human-parity voice agent.

WebSocket protocol:
  Client → Server:
    Binary frames: raw int16 PCM audio (16kHz, mono)
    Text "PING":   keepalive
    Text "END":    graceful client-initiated close

  Server → Client:
    Binary frames:               raw PCM audio (24kHz from OpenAI TTS)
    {"type": "transcript", ...}: display transcript
    {"type": "state", ...}:      state machine updates
    {"type": "session_end"}:     call is over

  Query parameters:
    persona_id:   optional preset persona name
    ocean_O/C/E/A/N: optional OCEAN scores (0-100 each)
"""

import asyncio
import json
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

import structlog
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse

from app.voice.config import voice_settings
from app.voice.core.latency_metrics import wf_mark_mic_chunk
from app.voice.core.main_loop import handle_utterance
from app.voice.core.session import ConversationSession, State
from app.voice.core.stt_client import close_deepgram_client_for_session
from app.voice.core.vad_engine import VADEngine
from app.voice.intelligence.silence_handler import SilenceHandler
from app.voice.memory.conversation_history import ConversationHistory
from app.voice.memory.session_store import get_transcript, register_session, remove_session
from app.voice.persona.ocean_mapper import OCEANVoiceMapper
from app.voice.persona.prompt_builder import build_system_prompt
from app.voice.persona.voice_selector import get_all_voice_params
from app.voice.scenarios.opening import deliver_opening

log = structlog.get_logger(__name__)

router = APIRouter(prefix="/voice", tags=["Voice Agent"])


# ── Default personas ───────────────────────────────────────────────────────────

DEFAULT_PERSONAS = {
    "aria": {
        "name": "Aria",
        "role": "Customer Support Specialist",
        "backstory": (
            "You're Aria, a warm and knowledgeable customer support specialist. "
            "You've been in this role for three years and genuinely enjoy helping people. "
            "You're direct but always kind, efficient but never rushed."
        ),
    },
    "marcus": {
        "name": "Marcus",
        "role": "Technical Advisor",
        "backstory": (
            "You're Marcus, a senior technical advisor. You speak with quiet authority, "
            "backed by years of experience. You don't waste words, but when you explain something, "
            "it lands clearly. You're patient, methodical, and occasionally dry-witted."
        ),
    },
    "luna": {
        "name": "Luna",
        "role": "Sales Consultant",
        "backstory": (
            "You're Luna, an enthusiastic and creative sales consultant. "
            "You love ideas and possibilities. You're naturally curious about people "
            "and enjoy finding the angle that genuinely helps them."
        ),
    },
    "default": {
        "name": "Aria",
        "role": "Voice Assistant",
        "backstory": "You are a helpful, warm, and natural-sounding voice assistant.",
    },
}

DEFAULT_OCEAN = {
    "aria": {"O": 55, "C": 65, "E": 70, "A": 80, "N": 30},
    "marcus": {"O": 60, "C": 85, "E": 30, "A": 55, "N": 25},
    "luna": {"O": 85, "C": 50, "E": 80, "A": 75, "N": 35},
    "default": {"O": 55, "C": 65, "E": 65, "A": 70, "N": 35},
}


# ── WebSocket handler ──────────────────────────────────────────────────────────


@router.websocket("/ws/{session_id}")
async def voice_websocket(
    ws: WebSocket,
    session_id: str,
    persona_id: str = Query(default="default"),
    ocean_O: float = Query(default=None),
    ocean_C: float = Query(default=None),
    ocean_E: float = Query(default=None),
    ocean_A: float = Query(default=None),
    ocean_N: float = Query(default=None),
    context: Optional[str] = Query(default=None),
):
    await ws.accept()

    # ── Build persona + OCEAN ──────────────────────────────────────────────────
    persona_key = persona_id.lower() if persona_id.lower() in DEFAULT_PERSONAS else "default"
    persona = DEFAULT_PERSONAS[persona_key]
    base_ocean = DEFAULT_OCEAN.get(persona_key, DEFAULT_OCEAN["default"]).copy()

    # Override OCEAN from query params if provided
    if ocean_O is not None:
        base_ocean["O"] = ocean_O
    if ocean_C is not None:
        base_ocean["C"] = ocean_C
    if ocean_E is not None:
        base_ocean["E"] = ocean_E
    if ocean_A is not None:
        base_ocean["A"] = ocean_A
    if ocean_N is not None:
        base_ocean["N"] = ocean_N

    voice_params = get_all_voice_params(base_ocean)

    # ── Build session ─────────────────────────────────────────────────────────
    session = ConversationSession(
        ws=ws,
        persona=persona,
        ocean=base_ocean,
        voice_params=voice_params,
        session_id=session_id,
    )

    # Attach silence handler
    silence_handler = SilenceHandler(session)
    session.silence_handler = silence_handler

    # Build system prompt and history
    system_prompt = build_system_prompt(persona, voice_params, context)
    session.history = ConversationHistory(
        system_prompt=system_prompt,
        window=voice_settings.LLM_HISTORY_WINDOW,
    )

    await register_session(session)

    log.info(
        "session.start",
        session_id=session_id,
        persona=persona["name"],
        ocean=base_ocean,
        voice=voice_params.get("openai_voice"),
    )

    # ── VAD setup ─────────────────────────────────────────────────────────────
    async def on_speech_start() -> None:
        session.mark_speech_event()

    async def on_speech_end(audio_np) -> None:
        if session.state not in (State.ENDED, State.CLOSING):
            await handle_utterance(audio_np, session)

    vad = VADEngine(
        session=session,
        on_speech_start=on_speech_start,
        on_speech_end=on_speech_end,
        vad_threshold=voice_settings.VAD_THRESHOLD,
        silence_ms=voice_settings.VAD_SILENCE_MS,
        grace_ms=voice_settings.BARGE_IN_GRACE_MS,
        max_utterance_sec=voice_settings.VAD_MAX_UTTERANCE_SEC,
    )

    # ── Opening greeting ──────────────────────────────────────────────────────
    session.transition(State.IDLE)
    opening_task = asyncio.create_task(deliver_opening(session))

    # ── Main receive loop ─────────────────────────────────────────────────────
    try:
        while session.state != State.ENDED:
            try:
                message = await asyncio.wait_for(ws.receive(), timeout=30.0)
            except asyncio.TimeoutError:
                # Send keepalive
                try:
                    await ws.send_text('{"type":"ping"}')
                except Exception:
                    break
                continue

            if message["type"] == "websocket.disconnect":
                break

            # Text control messages
            if message.get("text"):
                text = message["text"].strip()
                if text == "PING":
                    await ws.send_text('{"type":"pong"}')
                elif text == "END":
                    from app.voice.intelligence.conversation_closer import close_conversation

                    await close_conversation(session, user_initiated=True)
                    break
                else:
                    # May be JSON
                    try:
                        payload = json.loads(text)
                        if payload.get("type") == "ping":
                            await ws.send_text('{"type":"pong"}')
                    except json.JSONDecodeError:
                        pass

            # Binary audio data
            elif message.get("bytes"):
                pcm_bytes = message["bytes"]
                if session.state not in (State.ENDED, State.CLOSING):
                    try:
                        wf_mark_mic_chunk(session)
                    except Exception:
                        pass
                    await vad.process_chunk(pcm_bytes)

    except WebSocketDisconnect:
        log.info("session.ws_disconnect", session_id=session_id)
    except Exception as exc:
        log.error("session.error", session_id=session_id, error=str(exc))
    finally:
        # Cleanup
        silence_handler.stop()
        opening_task.cancel()
        await session.cancel_bot_speech()
        try:
            await close_deepgram_client_for_session(session)
        except Exception:
            pass
        await remove_session(session_id)
        log.info(
            "session.end",
            session_id=session_id,
            turns=session.turn_count,
            duration_sec=round(__import__("time").monotonic() - session.session_start_ts, 1),
            reason="disconnect",
        )


# ── Demo page ─────────────────────────────────────────────────────────────────


@router.get("/demo", response_class=HTMLResponse)
async def voice_demo():
    template_path = Path(__file__).parent.parent / "frontend" / "templates" / "voice_demo.html"
    if template_path.exists():
        return HTMLResponse(content=template_path.read_text())
    return HTMLResponse(content="<h1>Voice Demo</h1><p>Template not found. Start frontend.</p>")


# ── REST endpoints ─────────────────────────────────────────────────────────────


@router.get("/session/{session_id}/transcript")
async def get_session_transcript(session_id: str):
    """Retrieve full session transcript from SQLite."""
    transcript = await get_transcript(session_id)
    if transcript is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Session not found")
    return {"session_id": session_id, "transcript": transcript}


@router.get("/personas")
async def list_personas():
    """List available personas."""
    return {
        key: {
            "name": p["name"],
            "role": p["role"],
            "ocean": DEFAULT_OCEAN.get(key, DEFAULT_OCEAN["default"]),
        }
        for key, p in DEFAULT_PERSONAS.items()
    }
