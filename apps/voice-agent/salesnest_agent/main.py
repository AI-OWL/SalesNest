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
from salesnest_agent.api_client import complete_session
from salesnest_agent.assistant import SalesNestProspectAgent
from salesnest_agent.config_loader import load_agent_config
from salesnest_agent.pipeline import (
    attach_console_debug,
    attach_transcript_collector,
    build_agent_session,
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
    logger.info(
        "session_start session_id=%s scenario=%s persona=%s",
        session_id,
        scenario,
        config.get("persona_display_name"),
    )

    started = time.monotonic()
    transcript_entries: list[dict[str, str]] = []
    session = build_agent_session(config, console=is_console)
    agent = SalesNestProspectAgent(config, session_id=session_id)
    attach_transcript_collector(
        session,
        transcript_entries,
        on_assistant_text=agent.note_assistant_text,
    )
    if is_console:
        logger.info(
            "console_mode: allow mic for Terminal/Cursor in System Settings → Privacy → Microphone"
        )
        attach_console_debug(session)

    _wire_pickup_handler(ctx.room, agent)

    completed = False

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
                emotion_summary=agent.emotion_summary(),
            )
            logger.info(
                "session_complete_ok session_id=%s turns=%s duration_sec=%.1f emotion=%s",
                session_id,
                len(transcript_entries),
                duration,
                agent.emotion_summary().get("emotional_state"),
            )
        except Exception:
            completed = False  # allow shutdown retry
            logger.exception("session_complete_failed session_id=%s", session_id)

    @session.on("close")
    def _on_session_close(_ev: object) -> None:
        asyncio.create_task(_finalize())

    ctx.add_shutdown_callback(_finalize)

    await session.start(
        agent=agent,
        room=ctx.room,
        room_options=room_io.RoomOptions(
            audio_input=room_io.AudioInputOptions(),
        ),
    )


if __name__ == "__main__":
    cli.run_app(server)
