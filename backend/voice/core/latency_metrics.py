"""
Per-turn latency aggregation for dashboards (structured `turn.latency_breakdown` log).
"""

from __future__ import annotations

import json
import time
from typing import Any, Dict, List, Optional

import structlog

from voice.config import voice_settings

log = structlog.get_logger(__name__)


def reset_turn_latency(session: Any, stream_t0: float) -> None:
    """Call at the start of each LLM→TTS turn (before stream_llm)."""
    session._latency_stream_t0 = stream_t0  # type: ignore[attr-defined]
    session._latency_tts_by_sentence = []  # type: ignore[attr-defined]
    session._latency_first_tts_byte_offset_ms = None  # type: ignore[attr-defined]


def record_tts_first_audio(
    session: Any,
    *,
    sentence_index: int,
    first_audio_ms: int,
    model_id: str,
    chars: int,
) -> None:
    """Record first PCM chunk timing for one TTS sentence (OpenAI or Coqui)."""
    rows: Optional[List[Dict[str, Any]]] = getattr(session, "_latency_tts_by_sentence", None)
    if rows is None:
        return
    st0 = getattr(session, "_latency_stream_t0", None)
    if st0 is not None and getattr(session, "_latency_first_tts_byte_offset_ms", None) is None:
        session._latency_first_tts_byte_offset_ms = int(  # type: ignore[attr-defined]
            (time.monotonic() - float(st0)) * 1000
        )
    rows.append(
        {
            "sentence_index": sentence_index,
            "tts_first_audio_ms": int(first_audio_ms),
            "model": model_id,
            "chars": int(chars),
        }
    )


def collect_pipeline_ms(session: Any) -> Dict[str, Any]:
    """
    Millisecond breakdown from one user utterance to bot reply (set on session by main_loop / ingest).
    Use to find whether delay is STT, waiting on generation_lock, pre-stream work, LLM, or TTS.
    """
    out: Dict[str, Any] = {}
    for key, attr in (
        ("ingest", "_pipeline_ingest_ms"),
        ("stt", "_pipeline_stt_ms"),
        ("generation_lock_wait", "_pipeline_gen_lock_wait_ms"),
        ("turn_start_to_llm_stream", "_pipeline_pre_stream_ms"),
    ):
        v = getattr(session, attr, None)
        if v is not None:
            out[key] = int(v)
    return out


def clear_pipeline_ms(session: Any) -> None:
    for attr in (
        "_pipeline_ingest_ms",
        "_pipeline_stt_ms",
        "_pipeline_gen_lock_wait_ms",
        "_pipeline_pre_stream_ms",
        "_voice_turn_t0",
    ):
        if hasattr(session, attr):
            try:
                delattr(session, attr)
            except Exception:
                setattr(session, attr, None)


def log_turn_latency_breakdown(
    session: Any,
    *,
    turn: int,
    turn_wall_ms: int,
    llm_first_token_ms: Optional[int],
) -> None:
    """Single JSON payload per turn for log aggregation / Grafana / Loki."""
    rows: List[Dict[str, Any]] = list(getattr(session, "_latency_tts_by_sentence", None) or [])
    pipeline = collect_pipeline_ms(session)
    payload: Dict[str, Any] = {
        "schema": "turn_latency_v1",
        "session_id": str(session.session_id),
        "turn": int(turn),
        "turn_wall_ms": int(turn_wall_ms),
        "llm_model": str(voice_settings.LLM_MODEL),
        "llm_first_token_ms": llm_first_token_ms,
        "ms_stream_start_to_first_tts_byte": getattr(
            session, "_latency_first_tts_byte_offset_ms", None
        ),
        "tts_sentences": rows,
        "pipeline_ms": pipeline,
    }
    log.info(
        "turn.latency_breakdown",
        payload_json=json.dumps(payload, default=str),
        payload=payload,
    )
    # Single grep-friendly line for operators without JSON tooling.
    if pipeline:
        log.info(
            "turn.pipeline_ms",
            session_id=str(session.session_id),
            turn=int(turn),
            turn_wall_ms=int(turn_wall_ms),
            llm_first_token_ms=llm_first_token_ms,
            ingest_ms=pipeline.get("ingest"),
            stt_ms=pipeline.get("stt"),
            generation_lock_wait_ms=pipeline.get("generation_lock_wait"),
            pre_stream_ms=pipeline.get("turn_start_to_llm_stream"),
        )
    clear_pipeline_ms(session)
