"""STT → LLM → TTS pipeline and session event hooks."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from typing import Any, Optional

from livekit.agents import AgentSession, TurnHandlingOptions, inference
from livekit.agents.inference import TurnDetector
from livekit.agents.voice.events import ConversationItemAddedEvent
from livekit.plugins import deepgram, openai, silero

from salesnest_agent.practice_coach_gate import should_schedule_practice_coach_hint
from salesnest_agent.tts_sanitize import strip_stage_directions
from salesnest_agent.voice_pool import assign_voice

logger = logging.getLogger("salesnest-voice")


# Added silence before the model may start. Hard cap so a turn is not parked for seconds.
_ENDPOINTING_CAP_SECONDS = 0.8


def _bounded_delay(value: Any, default: float) -> float:
    try:
        seconds = float(value)
    except (TypeError, ValueError):
        seconds = default
    return min(max(seconds, 0.15), _ENDPOINTING_CAP_SECONDS)


def _livekit_tts(config: dict[str, Any]) -> inference.TTS:
    explicit_model = str(config.get("tts_model") or "").strip()
    explicit_voice = str(config.get("tts_voice") or "").strip()
    if explicit_model and explicit_voice:
        model, voice, label = explicit_model, explicit_voice, explicit_voice
    else:
        chosen = assign_voice(
            str(config.get("session_id") or "session"),
            str(config.get("voice_gender") or "neutral"),
        )
        model, voice, label = chosen.model, chosen.voice, chosen.label
    logger.info("livekit_voice label=%s model=%s voice=%s", label, model, voice)
    return inference.TTS(model=model, voice=voice, language="en")


def build_agent_session(
    config: dict[str, Any], *, console: bool = False
) -> AgentSession:
    llm_model = (config.get("llm_model") or "gpt-4o-mini").strip()
    dg_model = os.getenv("DEEPGRAM_MODEL") or (
        "nova-3" if console else "nova-2-general"
    )
    min_endpoint = _bounded_delay(config.get("min_endpointing_delay"), 0.22)
    max_endpoint = _bounded_delay(config.get("max_endpointing_delay"), 0.55)
    if max_endpoint < min_endpoint:
        max_endpoint = min_endpoint
    try:
        endpointing_ms = int(config.get("deepgram_endpointing_ms") or 200)
    except (TypeError, ValueError):
        endpointing_ms = 200
    endpointing_ms = min(max(endpointing_ms, 50), 400)
    try:
        vad_silence = float(config.get("vad_min_silence_seconds") or 0.25)
    except (TypeError, ValueError):
        vad_silence = 0.25
    # TurnDetector (livekit-agents 1.8+) requires at least 0.25s min silence.
    vad_silence = min(max(vad_silence, 0.25), 0.4)

    # Silero's stock 550ms silence plus a 2.8s endpoint wait blew the turn budget.
    # Speech-end and the endpoint cap stay under 800ms so the reply can start.
    stt = deepgram.STT(
        model=dg_model,
        language="en-US",
        endpointing_ms=endpointing_ms,
        utterance_end_ms=700 if console else None,
    )

    session_kwargs: dict[str, Any] = {
        "vad": silero.VAD.load(
            min_silence_duration=vad_silence,
            min_speech_duration=0.05,
            prefix_padding_duration=0.2,
        ),
        "stt": stt,
        "llm": openai.LLM(model=llm_model),
        "tts": _livekit_tts(config),
        "turn_detection": TurnDetector(),
        "min_endpointing_delay": min_endpoint,
        "max_endpointing_delay": max_endpoint,
        "turn_handling": TurnHandlingOptions(
            interruption={
                "resume_false_interruption": True,
                "false_interruption_timeout": 0.6,
            },
            preemptive_generation={"enabled": not console, "max_retries": 2},
        ),
    }
    if console:
        session_kwargs["aec_warmup_duration"] = 0.5

    return AgentSession(**session_kwargs)


def attach_transcript_collector(
    session: AgentSession,
    transcript_entries: list[dict[str, str]],
    *,
    room: Optional[Any] = None,
    session_id: str | None = None,
    session_mode: str | None = None,
) -> None:
    """Persist user/assistant lines for POST .../complete on hang-up.

    Each line carries wall-clock ``started_at_ms`` / ``ended_at_ms`` (epoch ms, sent
    as strings so older APIs that type the transcript as ``dict[str, str]`` accept it).
    The API lines these up with the browser recording for objection replay.
    """
    coach_hints_enabled = should_schedule_practice_coach_hint(session_mode)
    speaking_since: dict[str, float | None] = {"user": None, "assistant": None}

    @session.on("user_state_changed")
    def _on_user_state(ev: Any) -> None:
        if (
            getattr(ev, "new_state", None) == "speaking"
            and speaking_since["user"] is None
        ):
            speaking_since["user"] = time.time()

    @session.on("agent_state_changed")
    def _on_agent_state(ev: Any) -> None:
        if (
            getattr(ev, "new_state", None) == "speaking"
            and speaking_since["assistant"] is None
        ):
            speaking_since["assistant"] = time.time()

    @session.on("conversation_item_added")
    def _on_item(ev: ConversationItemAddedEvent) -> None:
        role = getattr(ev.item, "role", None)
        text = (getattr(ev.item, "text_content", None) or "").strip()
        if role not in ("user", "assistant") or not text:
            return
        # Keep transcripts readable — never store stage directions as spoken words.
        if role == "assistant":
            text = strip_stage_directions(text) or text
        ended = time.time()
        started = speaking_since.get(str(role)) or ended
        speaking_since[str(role)] = None
        entry = {
            "role": str(role),
            "content": text,
            "started_at_ms": str(int(min(started, ended) * 1000)),
            "ended_at_ms": str(int(ended * 1000)),
        }
        transcript_entries.append(entry)

        if (
            coach_hints_enabled
            and room is not None
            and session_id
            and str(role) == "user"
        ):
            turn_index = sum(
                1 for e in transcript_entries if str(e.get("role")) == "user"
            ) - 1

            async def _coach_hint() -> None:
                from salesnest_agent.api_client import fetch_practice_coach_hint

                try:
                    data = await fetch_practice_coach_hint(
                        session_id,
                        rep_line=text,
                        turn_index=max(0, turn_index),
                        transcript=list(transcript_entries),
                    )
                except Exception:
                    return
                hint = ""
                if isinstance(data, dict):
                    hint = str(data.get("hint") or "").strip()
                if not hint:
                    steps = (
                        "Acknowledge what they said.",
                        "Ask one short clarifying question.",
                        "Tie your next point to what they care about.",
                    )
                    hint = steps[min(max(0, turn_index), len(steps) - 1)]
                payload_hint = json.dumps(
                    {
                        "type": "coach_hint",
                        "turn_index": max(0, turn_index),
                        "content": hint,
                    }
                ).encode("utf-8")

                try:
                    await room.local_participant.publish_data(payload_hint, reliable=True)
                except Exception:
                    logger.warning("livekit_coach_hint_publish_failed", exc_info=True)

            try:
                asyncio.get_running_loop().create_task(_coach_hint())
            except RuntimeError:
                pass

        if room is not None:
            payload = json.dumps(
                {"type": "transcript", "role": str(role), "content": text}
            ).encode("utf-8")

            async def _publish() -> None:
                try:
                    await room.local_participant.publish_data(payload, reliable=True)
                except Exception:
                    logger.warning("livekit_transcript_publish_failed", exc_info=True)

            try:
                asyncio.get_running_loop().create_task(_publish())
            except RuntimeError:
                pass


def attach_console_debug(session: AgentSession) -> None:
    from livekit.agents.voice.events import (
        UserInputTranscribedEvent,
        UserStateChangedEvent,
    )

    @session.on("user_input_transcribed")
    def _on_user_transcript(ev: UserInputTranscribedEvent) -> None:
        logger.info("user_transcript final=%s text=%r", ev.is_final, ev.transcript)

    @session.on("user_state_changed")
    def _on_user_state(ev: UserStateChangedEvent) -> None:
        logger.info("user_state %s", ev.new_state)
