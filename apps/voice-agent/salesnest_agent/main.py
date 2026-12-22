"""
SalesNest LiveKit voice worker — entrypoint.

  python agent.py console   # local mic test
  python agent.py dev       # connect to LiveKit Cloud (used with SalesNest app)

Flow:
  1. User starts a call in the app → API creates training session + mints LiveKit token
  2. LiveKit dispatches this worker into room `salesnest-{session_id}`
  3. Worker loads persona/scenario from API → acts as the CUSTOMER on the call
  4. On hang-up → worker POSTs transcript + duration to API for scoring
"""

from __future__ import annotations

import asyncio
import http.server
import json
import logging
import math
import multiprocessing
import os
import threading
import time

from dotenv import load_dotenv
from livekit import rtc
from livekit.agents import AgentServer, JobContext, cli, room_io

from salesnest_agent.agent_name import resolved_agent_name
from salesnest_agent.api_client import complete_session, report_voice_selection
from salesnest_agent.assistant import SalesNestProspectAgent
from salesnest_agent.config_loader import load_agent_config
from salesnest_agent.pipeline import (
    attach_console_debug,
    attach_silence_watchdog,
    attach_transcript_collector,
    build_agent_session,
    resolve_session_voice,
)
from salesnest_agent.room_utils import is_console_room, session_id_from_room

load_dotenv()

logger = logging.getLogger("salesnest-voice")


def _load_threshold() -> float:
    """
    LiveKit refuses new jobs when worker load >= threshold (prod default 0.7).
    A single STT/LLM/TTS call often spikes a small EC2 above 70%, so concurrent
    trainees get "Voice agent did not join". Prefer near-capacity acceptance on
    this dedicated host unless overridden.
    """
    raw = (os.getenv("VOICE_AGENT_LOAD_THRESHOLD") or "0.95").strip().lower()
    if raw in ("inf", "infinity", "none"):
        return math.inf
    try:
        return max(0.1, min(1.0, float(raw)))
    except ValueError:
        return 0.95


def _init_process_timeout() -> float:
    raw = (os.getenv("VOICE_AGENT_INIT_TIMEOUT_SEC") or "30").strip()
    try:
        return max(10.0, float(raw))
    except ValueError:
        return 30.0


server = AgentServer(
    load_threshold=_load_threshold(),
    initialize_process_timeout=_init_process_timeout(),
)


_health_server_started = False


def _start_health_server() -> None:
    """Bind /health on the main worker only; skip job subprocesses / EADDRINUSE."""
    global _health_server_started
    if _health_server_started:
        return

    proc_name = multiprocessing.current_process().name
    if proc_name != "MainProcess":
        logger.info("voice_agent_health_server skip in process %s", proc_name)
        return

    port = int(os.getenv("VOICE_AGENT_HEALTH_PORT") or "8080")

    class _HealthHandler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if self.path == "/health":
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b"ok")
            else:
                self.send_response(404)
                self.end_headers()

        def log_message(self, format: str, *args: object) -> None:
            return

    try:
        httpd = http.server.HTTPServer(("", port), _HealthHandler)
    except OSError as exc:
        logger.warning(
            "voice_agent_health_server bind failed on port %s (already in use?): %s",
            port,
            exc,
        )
        return

    def _close_inherited_listen_fd() -> None:
        try:
            httpd.server_close()
        except Exception:
            pass

    if hasattr(os, "register_at_fork"):
        os.register_at_fork(after_in_child=_close_inherited_listen_fd)

    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    _health_server_started = True
    logger.info("voice_agent_health_server listening on port %s", port)


_start_health_server()


def _wire_pickup_handler(room: rtc.Room, agent: SalesNestProspectAgent) -> None:
    """Ringing UX: frontend sends {type:'pickup'} when the rep answers."""

    def _on_data(data_packet: rtc.DataPacket) -> None:
        try:
            msg = json.loads(data_packet.data.decode())
        except (json.JSONDecodeError, UnicodeDecodeError):
            return
        if msg.get("type") != "pickup":
            return
        asyncio.create_task(agent.on_pickup())

    room.on("data_received", _on_data)


_AGENT_NAME = resolved_agent_name()
logger.info(
    "voice_worker_agent_name=%s load_threshold=%s init_timeout=%.1f",
    _AGENT_NAME,
    _load_threshold(),
    _init_process_timeout(),
)


@server.rtc_session(agent_name=_AGENT_NAME)
async def entrypoint(ctx: JobContext) -> None:
    ctx.log_context_fields = {"room": ctx.room.name, "agent_name": _AGENT_NAME}
    is_console = is_console_room(ctx.room.name)
    session_id = None if is_console else session_id_from_room(ctx.room.name)

    if not is_console and not session_id:
        logger.error("room_missing_session_id room=%s", ctx.room.name)
        return

    # Join the room first so the frontend can clear its agent-join wait,
    # then load config (with retries) before starting audio.
    await ctx.connect()

    try:
        config = await load_agent_config(ctx, session_id)
    except Exception:
        logger.exception("agent_config_failed room=%s", ctx.room.name)
        return

    scenario = config.get("scenario_title") or config.get("persona_display_name")
    setup_hash = str(config.get("setup_hash") or "").strip() or None
    voice_seed = str(config.get("voice_seed") or session_id or "session").strip()

    # Validate dispatch metadata setup_hash against loaded config (fail loudly in strict dev/test mode).
    try:
        dispatch_raw = getattr(ctx.job, "metadata", "") or ""
        if dispatch_raw:
            dispatch_meta = json.loads(dispatch_raw)
            dispatch_hash = str(dispatch_meta.get("setup_hash") or "").strip()
            if dispatch_hash and setup_hash and dispatch_hash != setup_hash:
                msg = (
                    f"call_setup_hash_mismatch session_id={session_id} "
                    f"dispatch={dispatch_hash} api={setup_hash}"
                )
                if (os.getenv("VOICE_AGENT_STRICT_SETUP") or "").strip() in (
                    "1",
                    "true",
                    "yes",
                ):
                    raise RuntimeError(msg)
                logger.warning(msg)
    except RuntimeError:
        raise
    except Exception:
        pass

    chosen_voice = resolve_session_voice(config)
    logger.info(
        "session_start session_id=%s scenario=%s persona=%s setup_hash=%s voice_id=%s provider=%s",
        session_id,
        scenario,
        config.get("persona_display_name"),
        setup_hash,
        chosen_voice.voice,
        chosen_voice.provider,
    )

    if not is_console and session_id:
        asyncio.create_task(
            report_voice_selection(
                session_id,
                selected_voice_id=chosen_voice.voice,
                selected_voice_provider=chosen_voice.provider,
                selected_voice_label=chosen_voice.label,
                voice_seed=voice_seed,
                setup_hash=setup_hash,
            )
        )

    started = time.monotonic()
    transcript_entries: list[dict[str, str]] = []
    session = build_agent_session(config, console=is_console, chosen_voice=chosen_voice)
    attach_transcript_collector(
        session,
        transcript_entries,
        room=ctx.room,
        session_id=session_id or None,
        session_mode=str(config.get("session_mode") or ""),
    )
    if is_console:
        logger.info(
            "console_mode: allow mic for Terminal/Cursor in System Settings → Privacy → Microphone"
        )
        attach_console_debug(session)

    completed = False
    call_end_state: dict[str, str | None] = {"reason": None, "message": None}
    ending_triggered = False

    async def _finalize() -> None:
        """Persist transcript as soon as the call ends (not only on job teardown)."""
        nonlocal completed
        if completed or is_console:
            return
        completed = True
        duration = max(0.0, time.monotonic() - started)
        try:
            await complete_session(
                session_id or "",
                transcript=transcript_entries,
                duration_sec=duration,
                call_end_reason=call_end_state["reason"],
                call_end_message=call_end_state["message"],
                selected_voice_id=chosen_voice.voice,
                selected_voice_provider=chosen_voice.provider,
                voice_seed=voice_seed,
                setup_hash=setup_hash,
            )
            logger.info(
                "session_complete_ok session_id=%s turns=%s duration_sec=%.1f reason=%s voice=%s",
                session_id,
                len(transcript_entries),
                duration,
                call_end_state["reason"],
                chosen_voice.label,
            )
        except Exception:
            completed = False  # allow shutdown retry
            logger.exception("session_complete_failed session_id=%s", session_id)

    async def _trigger_call_end(reason: str, message: str = "") -> None:
        """End the call from the customer side (arrogant hang-up, silence timeout, or natural close)."""
        nonlocal ending_triggered
        if ending_triggered:
            return
        ending_triggered = True
        call_end_state["reason"] = reason
        call_end_state["message"] = message or None

        logger.info(
            "customer_ended_call session_id=%s reason=%s message=%r",
            session_id,
            reason,
            (message or "")[:120],
        )

        # Notify the frontend immediately over the LiveKit data channel.
        if ctx.room is not None and ctx.room.local_participant is not None:
            try:
                if reason == "customer_hung_up_irritated":
                    frust_payload = json.dumps(
                        {"type": "frustration_update", "level": 100, "call_lost": True}
                    ).encode("utf-8")
                    await ctx.room.local_participant.publish_data(
                        frust_payload, reliable=True
                    )
                end_payload = json.dumps(
                    {
                        "type": "call_ended",
                        "reason": reason,
                        "message": message,
                    }
                ).encode("utf-8")
                await ctx.room.local_participant.publish_data(
                    end_payload, reliable=True
                )
            except Exception:
                logger.warning("livekit_call_ended_publish_failed", exc_info=True)

        await _finalize()
        # Give the reliable data packet a brief moment to arrive before disconnecting.
        await asyncio.sleep(0.35)
        try:
            await session.aclose()
        except Exception:
            logger.debug("session_aclose_ignored", exc_info=True)
        try:
            await ctx.room.disconnect()
        except Exception:
            logger.debug("room_disconnect_ignored", exc_info=True)

    agent = SalesNestProspectAgent(config, on_call_end=_trigger_call_end)
    _wire_pickup_handler(ctx.room, agent)

    stop_silence_watchdog = attach_silence_watchdog(
        session,
        config=config,
        is_ready=lambda: agent.greeted and not ending_triggered,
        on_silence_hangup=_trigger_call_end,
        nudge_seconds=float(config.get("silence_nudge_seconds") or 8.0),
        hangup_seconds=float(config.get("silence_hangup_seconds") or 8.0),
    )

    @session.on("close")
    def _on_session_close(_ev: object) -> None:
        stop_silence_watchdog()
        asyncio.create_task(_finalize())

    ctx.add_shutdown_callback(_finalize)

    await session.start(
        agent=agent,
        room=ctx.room,
        room_options=room_io.RoomOptions(
            audio_input=room_io.AudioInputOptions(),
        ),
    )

    if ctx.room is not None and ctx.room.local_participant is not None:
        try:
            ready_payload = json.dumps(
                {
                    "type": "agent_ready",
                    "setup_hash": setup_hash,
                    "selected_voice_id": chosen_voice.voice,
                    "selected_voice_provider": chosen_voice.provider,
                    "selected_voice_label": chosen_voice.label,
                }
            ).encode("utf-8")
            await ctx.room.local_participant.publish_data(ready_payload, reliable=True)
        except Exception:
            logger.debug("livekit_agent_ready_publish_failed", exc_info=True)


if __name__ == "__main__":
    cli.run_app(server)
