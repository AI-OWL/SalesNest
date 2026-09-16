"""STT → LLM → TTS pipeline and session event hooks."""

from __future__ import annotations

import logging
import os
from typing import Any

from livekit.agents import AgentSession, TurnHandlingOptions
from livekit.agents.inference import TurnDetector
from livekit.agents.voice.events import ConversationItemAddedEvent
from livekit.plugins import deepgram, openai, silero

logger = logging.getLogger("salesnest-voice")


def build_agent_session(config: dict[str, Any], *, console: bool = False) -> AgentSession:
    openai_voice = (config.get("openai_voice") or "nova").strip()
    llm_model = (config.get("llm_model") or "gpt-4o-mini").strip()
    dg_model = os.getenv("DEEPGRAM_MODEL") or ("nova-3" if console else "nova-2-general")

    # Semantic turn detection (LiveKit TurnDetector) pairs with Silero VAD for natural
    # end-of-turn — avoids cutting reps off mid-thought vs aggressive STT endpointing alone.
    stt = deepgram.STT(
        model=dg_model,
        language="en-US",
        endpointing_ms=300,
        utterance_end_ms=1200 if console else None,
    )

    session_kwargs: dict[str, Any] = {
        "vad": silero.VAD.load(),
        "stt": stt,
        "llm": openai.LLM(model=llm_model),
        "tts": openai.TTS(model=os.getenv("OPENAI_TTS_MODEL") or "tts-1", voice=openai_voice),
        "turn_detection": TurnDetector(),
        "min_endpointing_delay": 0.45,
        "max_endpointing_delay": 2.8,
        "turn_handling": TurnHandlingOptions(
            interruption={
                "resume_false_interruption": True,
                "false_interruption_timeout": 1.0,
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
    on_assistant_text=None,
) -> None:
    """Persist user/assistant lines for POST .../complete on hang-up."""

    @session.on("conversation_item_added")
    def _on_item(ev: ConversationItemAddedEvent) -> None:
        role = getattr(ev.item, "role", None)
        text = (getattr(ev.item, "text_content", None) or "").strip()
        if role in ("user", "assistant") and text:
            transcript_entries.append({"role": str(role), "content": text})
            if role == "assistant" and callable(on_assistant_text):
                try:
                    on_assistant_text(text)
                except Exception:
                    logger.exception("on_assistant_text_failed")


def attach_console_debug(session: AgentSession) -> None:
    from livekit.agents.voice.events import UserInputTranscribedEvent, UserStateChangedEvent

    @session.on("user_input_transcribed")
    def _on_user_transcript(ev: UserInputTranscribedEvent) -> None:
        logger.info("user_transcript final=%s text=%r", ev.is_final, ev.transcript)

    @session.on("user_state_changed")
    def _on_user_state(ev: UserStateChangedEvent) -> None:
        logger.info("user_state %s", ev.new_state)
