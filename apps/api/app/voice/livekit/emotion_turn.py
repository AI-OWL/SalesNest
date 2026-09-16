"""LiveKit internal: assess one rep turn and update buyer emotional state."""

from __future__ import annotations

import logging
import time
from typing import Any, Optional
from uuid import UUID

from app.features.training.data import TrainingData
from app.features.training.voice_persona_bridge import coerce_training_session_metadata
from app.voice.config import voice_settings
from app.voice.emotion.buyer_emotion_assessor import llm_assess_turn
from app.voice.emotion.buyer_emotional_state import (
    EmotionRuntime,
    apply_turn_assessment,
    infer_scenario_type_from_meta,
    stamp_emotion_metadata,
)
from app.voice.emotion.render_emotional_state import render_emotional_state_instructions

log = logging.getLogger(__name__)


async def process_emotion_turn(
    session_id: str,
    *,
    user_text: str,
    recent_history: Optional[list[dict[str, str]]] = None,
    buyer_text: Optional[str] = None,
) -> dict[str, Any]:
    """
    Classify the latest rep utterance, update session_metadata emotional_state,
    and return the prompt block for the buyer reply.

    Latency: awaits a small-model assessor with a short timeout; falls back to
    heuristics so the voice turn is never blocked indefinitely.
    """
    started = time.perf_counter()
    from app.database import get_db_session
    from app.models.training_sessions import TrainingSession

    with get_db_session() as db:
        ts = db.query(TrainingSession).filter(TrainingSession.id == UUID(session_id)).first()
        if not ts:
            return {"ok": False, "error": "session_not_found"}
        meta = coerce_training_session_metadata(ts)

    assessment_mode = str(meta.get("mode") or "") == "hatch_module_assessment"
    meta = stamp_emotion_metadata(
        meta,
        disc_type=str(meta.get("emotion_disc_type") or meta.get("disc_type") or "S"),
        call_direction=str(meta.get("call_direction") or "outbound"),
        training_case=str(meta.get("training_case") or "typical"),
        scenario_type=infer_scenario_type_from_meta(meta),
        difficulty=str(meta.get("emotion_difficulty") or meta.get("difficulty") or "medium"),
        assessment_mode=assessment_mode,
    )
    runtime = EmotionRuntime.from_metadata(meta)
    if buyer_text:
        from app.voice.emotion.buyer_emotional_state import mark_buyer_objection

        mark_buyer_objection(runtime, buyer_text)

    api_key = (getattr(voice_settings, "OPENAI_API_KEY", None) or "").strip()
    if not api_key:
        try:
            from app.config import settings as app_settings

            api_key = (getattr(app_settings, "OPENAI_API_KEY", None) or "").strip()
        except Exception:
            api_key = ""
    assess_model = getattr(voice_settings, "EMOTION_ASSESS_MODEL", None) or "gpt-4o-mini"
    timeout = float(getattr(voice_settings, "EMOTION_ASSESS_TIMEOUT_SEC", 1.2) or 1.2)

    assessment = await llm_assess_turn(
        user_text=user_text,
        emotional_state=runtime.state,
        disc_type=runtime.disc_type,
        recent_history=recent_history,
        openai_api_key=api_key,
        model=str(assess_model),
        timeout_sec=timeout,
    )
    previous = runtime.state
    new_state = apply_turn_assessment(runtime, assessment, trigger_text=user_text)
    patch = runtime.to_metadata_patch()
    TrainingData.merge_session_metadata(session_id, patch)

    instructions = render_emotional_state_instructions(
        emotional_state=new_state,
        disc_type=runtime.disc_type,
        difficulty=runtime.difficulty,
        assessment_ceiling=runtime.ceiling.value == "open",
    )
    elapsed_ms = int((time.perf_counter() - started) * 1000)
    log.info(
        "emotion_turn session_id=%s turn=%s %s→%s direction=%s difficulty=%s elapsed_ms=%s reason=%s",
        session_id,
        runtime.turn_number,
        previous.value,
        new_state.value,
        assessment.direction.value,
        runtime.difficulty,
        elapsed_ms,
        assessment.reason,
    )
    return {
        "ok": True,
        "emotional_state": new_state.value,
        "previous_state": previous.value,
        "direction": assessment.direction.value,
        "reason": assessment.reason,
        "signals": list(assessment.signals or []),
        "turn_number": runtime.turn_number,
        "moment_events": [e.to_dict() for e in runtime.moment_events],
        "instructions": instructions,
        "assess_elapsed_ms": elapsed_ms,
        "disc_type": runtime.disc_type,
        "difficulty": runtime.difficulty,
        "emotion_ceiling": runtime.ceiling.value,
    }


def persist_emotion_summary_from_complete(
    session_id: str,
    *,
    emotion_summary: Optional[dict[str, Any]] = None,
) -> None:
    """Merge worker-finalized emotion payload into session metadata on hang-up."""
    if not emotion_summary or not isinstance(emotion_summary, dict):
        return
    patch: dict[str, Any] = {}
    for key in (
        "emotional_state",
        "initial_emotional_state",
        "emotion_peak_state",
        "moment_events",
        "emotion_turn_log",
        "emotion_disc_type",
        "emotion_ceiling",
    ):
        if key in emotion_summary and emotion_summary[key] is not None:
            patch[key] = emotion_summary[key]
    if patch:
        TrainingData.merge_session_metadata(session_id, patch)
