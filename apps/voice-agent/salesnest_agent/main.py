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
import json
import logging
import math
import os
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
    LiveKit refuses new jobs when worker load >= threshold (SDK prod default 0.7).

    On a single small voice EC2, one STT/LLM/TTS call routinely spikes CPU past
    70–95%, so concurrent trainees get \"Voice agent did not join\". Default to
    infinity so this host never refuses jobs — better a slower call than a hard
    failure. Override with VOICE_AGENT_LOAD_THRESHOLD=0.95 if you run a large fleet
    and want load shedding.
    """
    raw = (os.getenv("VOICE_AGENT_LOAD_THRESHOLD") or "inf").strip().lower()
    if raw in ("inf", "infinity", "none", ""):
        return math.inf
    try:
        return max(0.1, min(1.0, float(raw)))
    except ValueError:
        return math.inf


def _init_process_timeout() -> float:
    raw = (os.getenv("VOICE_AGENT_INIT_TIMEOUT_SEC") or "30").strip()
    try:
        return max(10.0, float(raw))
    except ValueError:
        return 30.0


def _num_idle_processes() -> int:
    """
    Pre-warmed job processes so 8 concurrent joins do not wait on cold starts.
    Keep modest per host (default 4); run 2× voice EC2s for ~8 simultaneous calls.
    """
    raw = (os.getenv("VOICE_AGENT_NUM_IDLE_PROCESSES") or "4").strip()
    try:
        return max(1, min(16, int(raw)))
    except ValueError:
        return 4


server = AgentServer(
    load_threshold=_load_threshold(),
    initialize_process_timeout=_init_process_timeout(),
    num_idle_processes=_num_idle_processes(),
)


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
    "voice_worker_agent_name=%s load_threshold=%s init_timeout=%.1f idle_processes=%s",
    _AGENT_NAME,
    _load_threshold(),
    _init_process_timeout(),
    _num_idle_processes(),
)


@server.rtc_session(agent_name=_AGENT_NAME)
async def entrypoint(ctx: JobContext) -> None:
    ctx.log_context_fields = {"room": ctx.room.name, "agent_name": _AGENT_NAME}
    is_console = is_console_room(ctx.room.name)
    session_id = None if is_console else session_id_from_room(ctx.room.name)

    if not is_console and not session_id:
        logger.error("room_missing_session_id room=%s", ctx.room.name)
        return

    # Load config BEFORE joining the room so a secret/API failure never trips
    # the frontend "agent joined" path (ParticipantConnected) then goes silent.
    try:
        config = await load_agent_config(ctx, session_id)
    except Exception:
        logger.exception("agent_config_failed room=%s", ctx.room.name)
        return

    await ctx.connect()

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
    attach_transcript_collector(session, transcript_entries)
    if is_console:
        logger.info(
            "console_mode: allow mic for Terminal/Cursor in System Settings → Privacy → Microphone"
        )
        attach_console_debug(session)

    agent = SalesNestProspectAgent(config)
    _wire_pickup_handler(ctx.room, agent)

    async def _shutdown() -> None:
        duration = max(0.0, time.monotonic() - started)
        if is_console:
            logger.info("console_session_ended duration_sec=%.1f", duration)
            return
        try:
            await complete_session(
                session_id or "",
                transcript=transcript_entries,
                duration_sec=duration,
            )
        except Exception:
            logger.exception("session_complete_failed session_id=%s", session_id)

    ctx.add_shutdown_callback(_shutdown)

    await session.start(
        agent=agent,
        room=ctx.room,
        room_options=room_io.RoomOptions(
            audio_input=room_io.AudioInputOptions(),
        ),
    )


if __name__ == "__main__":
    cli.run_app(server)
