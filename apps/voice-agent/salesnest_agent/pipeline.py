"""STT → LLM → TTS pipeline, transcript collector, and 8-second silence watchdog."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from collections.abc import Awaitable, Callable
from typing import Any, Optional

from livekit.agents import AgentSession, TurnHandlingOptions, inference
from livekit.agents.inference import TurnDetector
from livekit.agents.voice.events import ConversationItemAddedEvent
from livekit.plugins import deepgram, openai, silero

from salesnest_agent.practice_coach_gate import should_schedule_practice_coach_hint
from salesnest_agent.tts_sanitize import strip_stage_directions
from salesnest_agent.voice_pool import LiveKitVoice, assign_voice

logger = logging.getLogger("salesnest-voice")


# Added silence before the model may start. Hard cap so a turn is not parked for seconds.
_ENDPOINTING_CAP_SECONDS = 0.8


def _bounded_delay(value: Any, default: float) -> float:
    try:
        seconds = float(value)
    except (TypeError, ValueError):
        seconds = default
    return min(max(seconds, 0.15), _ENDPOINTING_CAP_SECONDS)


def resolve_session_voice(config: dict[str, Any]) -> LiveKitVoice:
    """Select one voice ONCE per call based on gender, personality, mood, and recent history."""
    explicit_model = str(config.get("tts_model") or "").strip()
    explicit_voice = str(config.get("tts_voice") or "").strip()
    if explicit_model and explicit_voice:
        return LiveKitVoice(
            model=explicit_model,
            voice=explicit_voice,
            gender=str(config.get("voice_gender") or "neutral"),
            label=explicit_voice,
            style=str(config.get("personality_voice_style") or "neutral"),
        )
    recent = config.get("recent_voice_ids")
    recent_list = list(recent) if isinstance(recent, list) else None
    return assign_voice(
        str(config.get("session_id") or "session"),
        str(config.get("voice_gender") or config.get("customer_gender") or "neutral"),
        str(config.get("personality_voice_style") or "neutral"),
        recent_voice_ids=recent_list,
        voice_seed=str(config.get("voice_seed") or "") or None,
        customer_personality=str(config.get("customer_personality") or "") or None,
        customer_mood=str(config.get("customer_mood") or "") or None,
    )


def _session_tts(config: dict[str, Any], chosen: LiveKitVoice | None = None):
    """Prefer the persona's ElevenLabs voice when the worker has a key."""
    key = (os.getenv("ELEVENLABS_API_KEY") or os.getenv("ELEVEN_API_KEY") or "").strip()
    voice_id = str(config.get("tts_voice") or "").strip()
    if key and voice_id and str(config.get("tts_provider") or "") == "elevenlabs":
        try:
            from livekit.plugins import elevenlabs

            model = str(config.get("tts_model") or "eleven_turbo_v2_5").strip()
            raw = config.get("tts_voice_settings") if isinstance(config.get("tts_voice_settings"), dict) else {}
            settings = elevenlabs.VoiceSettings(
                stability=float(raw.get("stability", 0.42)),
                similarity_boost=float(raw.get("similarity_boost", 0.76)),
                style=float(raw.get("style", 0.28)),
                use_speaker_boost=True,
            )
            logger.info("elevenlabs_voice voice_id=%s model=%s", voice_id, model)
            return elevenlabs.TTS(voice_id=voice_id, model=model, api_key=key, voice_settings=settings)
        except Exception:
            logger.exception("elevenlabs_tts_unavailable voice_id=%s", voice_id)
    return _livekit_tts(config, chosen=chosen)


def _livekit_tts(
    config: dict[str, Any], chosen: LiveKitVoice | None = None
) -> inference.TTS:
    voice_choice = chosen or resolve_session_voice(config)
    logger.info(
        "livekit_voice label=%s model=%s voice=%s gender=%s personality=%s mood=%s setup_hash=%s",
        voice_choice.label,
        voice_choice.model,
        voice_choice.voice,
        voice_choice.gender,
        config.get("customer_personality") or "generic",
        config.get("customer_mood") or "calm",
        config.get("setup_hash") or "",
    )
    return inference.TTS(
        model=voice_choice.model, voice=voice_choice.voice, language="en"
    )


def build_agent_session(
    config: dict[str, Any],
    *,
    console: bool = False,
    chosen_voice: LiveKitVoice | None = None,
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

    stt = deepgram.STT(
        model=dg_model,
        language="en-US",
        endpointing_ms=endpointing_ms,
        utterance_end_ms=700 if console else None,
    )

    session_kwargs: dict[str, Any] = {
        "vad": silero.VAD.load(
            min_silence_duration=vad_silence,
            min_speech_duration=0.08,
            prefix_padding_duration=0.2,
        ),
        "stt": stt,
        "llm": openai.LLM(model=llm_model),
        "tts": _session_tts(config, chosen=chosen_voice),
        "turn_detection": TurnDetector(),
        "min_endpointing_delay": min_endpoint,
        "max_endpointing_delay": max_endpoint,
        "turn_handling": TurnHandlingOptions(
            interruption={
                "resume_false_interruption": True,
                "false_interruption_timeout": 0.65,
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
    """Persist user/assistant lines for POST .../complete on hang-up."""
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
            turn_index = (
                sum(1 for e in transcript_entries if str(e.get("role")) == "user") - 1
            )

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
                    await room.local_participant.publish_data(
                        payload_hint, reliable=True
                    )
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


def attach_silence_watchdog(
    session: AgentSession,
    *,
    config: dict[str, Any],
    is_ready: Callable[[], bool],
    on_silence_hangup: Callable[[str, str], Awaitable[None]],
    nudge_seconds: float = 8.0,
    hangup_seconds: float = 8.0,
) -> Callable[[], None]:
    """Monitor rep silence after the customer finishes speaking.

    - If the rep stays silent for > nudge_seconds (default 8s), the customer checks in
      naturally ("Hello? Are you still there?").
    - If the rep stays silent for another hangup_seconds (default 8s), the customer
      hangs up naturally and triggers `on_silence_hangup`.
    - Any rep speech immediately resets the silence counter.
    """
    nudge_after = max(4.0, float(nudge_seconds))
    hangup_after = max(4.0, float(hangup_seconds))
    personality = str(config.get("customer_personality") or "generic").strip().lower()

    state: dict[str, Any] = {
        "user_speaking": False,
        "agent_busy": False,
        "idle_since": time.monotonic(),
        "nudges": 0,
        "stopped": False,
    }

    def _reset_timer(*, reset_nudges: bool = False) -> None:
        state["idle_since"] = time.monotonic()
        if reset_nudges:
            state["nudges"] = 0

    @session.on("user_state_changed")
    def _on_user_state(ev: Any) -> None:
        new_state = getattr(ev, "new_state", None)
        if new_state == "speaking":
            state["user_speaking"] = True
            _reset_timer(reset_nudges=True)
        else:
            state["user_speaking"] = False
            _reset_timer(reset_nudges=False)

    @session.on("agent_state_changed")
    def _on_agent_state(ev: Any) -> None:
        new_state = getattr(ev, "new_state", None)
        if new_state in ("speaking", "thinking"):
            state["agent_busy"] = True
            _reset_timer(reset_nudges=False)
        else:
            state["agent_busy"] = False
            _reset_timer(reset_nudges=False)

    @session.on("conversation_item_added")
    def _on_conv_item(ev: ConversationItemAddedEvent) -> None:
        role = getattr(ev.item, "role", None)
        if role == "user":
            _reset_timer(reset_nudges=True)
        elif role == "assistant":
            _reset_timer(reset_nudges=False)

    def _nudge_line() -> str:
        if personality == "aggressive":
            return (
                "Hello? Are you still there, or did you just call me to sit in silence?"
            )
        if personality == "kind":
            return "Hey, hello? Are you still there? I think you might've cut out."
        if personality == "introvert":
            return "Uh, hello? Can you still hear me?"
        return "Hello? Are you still there?"

    def _hangup_line() -> str:
        if personality == "aggressive":
            return "Alright, I don't have time to sit on dead air. I'm hanging up."
        if personality == "kind":
            return "Okay, sounds like we lost the connection — feel free to try me back later. Bye!"
        if personality == "introvert":
            return "Okay, I can't hear anything... I'm gonna hang up. Bye."
        return "Alright, I can't hear you on my end, so I'm gonna let you go. Bye."

    async def _loop() -> None:
        try:
            while not state["stopped"]:
                await asyncio.sleep(0.5)
                if state["stopped"]:
                    return
                if not is_ready() or state["user_speaking"] or state["agent_busy"]:
                    state["idle_since"] = time.monotonic()
                    continue

                elapsed = time.monotonic() - float(state["idle_since"])
                if state["nudges"] == 0 and elapsed >= nudge_after:
                    state["nudges"] = 1
                    state["agent_busy"] = True
                    line = _nudge_line()
                    logger.info(
                        "silence_watchdog_nudge elapsed=%.1fs personality=%s",
                        elapsed,
                        personality,
                    )
                    try:
                        speech = session.say(line, allow_interruptions=True)
                        await speech.wait_for_playout()
                    except Exception:
                        logger.warning("silence_watchdog_nudge_failed", exc_info=True)
                    finally:
                        state["agent_busy"] = False
                        state["idle_since"] = time.monotonic()
                elif state["nudges"] >= 1 and elapsed >= hangup_after:
                    state["stopped"] = True
                    state["agent_busy"] = True
                    line = _hangup_line()
                    logger.info(
                        "silence_watchdog_hangup elapsed=%.1fs personality=%s",
                        elapsed,
                        personality,
                    )
                    try:
                        speech = session.say(line, allow_interruptions=False)
                        await speech.wait_for_playout()
                    except Exception:
                        logger.warning(
                            "silence_watchdog_hangup_say_failed", exc_info=True
                        )
                    await on_silence_hangup("silence_timeout", line)
                    return
        except asyncio.CancelledError:
            return

    task = asyncio.create_task(_loop())

    def _stop() -> None:
        state["stopped"] = True
        if not task.done():
            task.cancel()

    @session.on("close")
    def _on_close(_ev: object) -> None:
        _stop()

    return _stop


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
