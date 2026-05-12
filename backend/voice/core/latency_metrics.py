"""
Per-turn latency aggregation: pipeline ms, waterfall events, rolling p50/p95.

Structured logs:
  - turn.latency_breakdown (legacy compat)
  - turn.waterfall (full stage list + deltas)
  - turn.latency_percentiles (rolling p50/p95 over recent turns)
"""

from __future__ import annotations

import json
import math
import time
from collections import deque
from typing import Any, Deque, Dict, List, Optional

import structlog

from voice.config import voice_settings

log = structlog.get_logger(__name__)

# Rolling window for percentile stats (process-local).
_ROLLING_MAX: int = 256
_rolling_e2e_ms: Deque[float] = deque(maxlen=_ROLLING_MAX)
_rolling_barge_ms: Deque[float] = deque(maxlen=_ROLLING_MAX)


def _percentile(sorted_vals: List[float], q: float) -> Optional[float]:
    if not sorted_vals:
        return None
    if len(sorted_vals) == 1:
        return float(sorted_vals[0])
    idx = (len(sorted_vals) - 1) * q
    lo = int(math.floor(idx))
    hi = int(math.ceil(idx))
    if lo == hi:
        return float(sorted_vals[lo])
    return float(sorted_vals[lo] * (hi - idx) + sorted_vals[hi] * (idx - lo))


def _p50_p95(samples: Deque[float]) -> tuple[Optional[float], Optional[float]]:
    if not samples:
        return None, None
    s = sorted(samples)
    return _percentile(s, 0.50), _percentile(s, 0.95)


def record_rolling_e2e_ms(ms: float) -> None:
    if ms >= 0:
        _rolling_e2e_ms.append(ms)


def record_rolling_barge_reaction_ms(ms: float) -> None:
    if ms >= 0:
        _rolling_barge_ms.append(ms)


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
    wf = getattr(session, "_latency_waterfall", None)
    if wf is not None and wf.get("first_audio_byte_mono") is None:
        wf["first_audio_byte_mono"] = time.monotonic()


def wf_reset_for_new_user_utterance(session: Any) -> None:
    """Call from VAD on speech start — new user turn."""
    session._latency_waterfall = {  # type: ignore[attr-defined]
        "schema": "turn_waterfall_v2",
        "vad_speech_start_mono": None,
        "vad_speech_end_mono": None,
        "ingest_enter_mono": None,
        "stt_partial_proxy_ms": None,
        "stt_final_mono": None,
        "classifier_done_mono": None,
        "llm_stream_start_mono": None,
        "llm_first_token_mono": None,
        "first_sentence_boundary_mono": None,
        "first_tts_request_mono": None,
        "first_audio_byte_mono": None,
        "playback_complete_mono": None,
        "barge_in_mono": None,
        "barge_in_from_bot_start_ms": None,
    }


def wf_mark_mic_chunk(session: Any) -> None:
    """Call on each audio chunk from client (compat or raw router)."""
    t = time.monotonic()
    session._wf_mic_last_chunk_mono = t  # type: ignore[attr-defined]


def wf_mark_vad_speech_start(session: Any) -> None:
    # Always reset so stale classifier/STT/LLM monos from a prior partial turn cannot
    # corrupt turn.waterfall / turn.latency_summary (seen in logs: classifier before stt_final).
    wf_reset_for_new_user_utterance(session)
    wf = session._latency_waterfall  # type: ignore[attr-defined]
    wf["vad_speech_start_mono"] = time.monotonic()
    wf["mic_at_speech_start_mono"] = getattr(session, "_wf_mic_last_chunk_mono", None)


def wf_mark_vad_speech_end(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        wf_reset_for_new_user_utterance(session)
        wf = session._latency_waterfall  # type: ignore[attr-defined]
    wf["vad_speech_end_mono"] = time.monotonic()


def wf_mark_ingest_enter(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    wf["ingest_enter_mono"] = time.monotonic()


def wf_mark_stt_partial_proxy(session: Any, http_ttfb_ms: Optional[int]) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    wf["stt_partial_proxy_ms"] = http_ttfb_ms
    wf["stt_mode"] = "deepgram_rest_ttfb"


def wf_mark_stt_final(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    wf["stt_final_mono"] = time.monotonic()


def wf_mark_classifier_done(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    wf["classifier_done_mono"] = time.monotonic()


def wf_mark_llm_stream_start(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    wf["llm_stream_start_mono"] = time.monotonic()


def wf_mark_llm_first_token(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    wf["llm_first_token_mono"] = time.monotonic()


def wf_mark_first_sentence_boundary(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    if wf.get("first_sentence_boundary_mono") is None:
        wf["first_sentence_boundary_mono"] = time.monotonic()


def wf_mark_first_tts_request(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    if wf.get("first_tts_request_mono") is None:
        wf["first_tts_request_mono"] = time.monotonic()


def wf_mark_playback_complete(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        return
    wf["playback_complete_mono"] = time.monotonic()


def wf_mark_barge_in(session: Any) -> None:
    wf = getattr(session, "_latency_waterfall", None)
    if wf is None:
        wf_reset_for_new_user_utterance(session)
        wf = session._latency_waterfall  # type: ignore[attr-defined]
    t = time.monotonic()
    wf["barge_in_mono"] = t
    bot0 = float(getattr(session, "bot_speech_start_ts", 0.0) or 0.0)
    if bot0 > 0:
        wf["barge_in_from_bot_start_ms"] = int(max(0.0, (t - bot0) * 1000))


def collect_pipeline_ms(session: Any) -> Dict[str, Any]:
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


def _mono_delta(a: Optional[float], b: Optional[float]) -> Optional[int]:
    if a is None or b is None:
        return None
    return int(max(0.0, (b - a) * 1000))


def build_waterfall_deltas(wf: Dict[str, Any]) -> Dict[str, Any]:
    """Human-readable ms between stages (monotonic clock)."""
    v_end = wf.get("vad_speech_end_mono")
    ing = wf.get("ingest_enter_mono")
    stt_f = wf.get("stt_final_mono")
    cls = wf.get("classifier_done_mono")
    llm0 = wf.get("llm_stream_start_mono")
    llm1 = wf.get("llm_first_token_mono")
    fsb = wf.get("first_sentence_boundary_mono")
    tts0 = wf.get("first_tts_request_mono")
    aud0 = wf.get("first_audio_byte_mono")
    pb = wf.get("playback_complete_mono")

    out: Dict[str, Any] = {
        "ms_speech_end_to_ingest": _mono_delta(v_end, ing),
        "ms_ingest_to_stt_final": _mono_delta(ing, stt_f),
        "ms_stt_final_to_classifier": _mono_delta(stt_f, cls),
        "ms_classifier_to_llm_start": _mono_delta(cls, llm0),
        "ms_llm_start_to_first_token": _mono_delta(llm0, llm1),
        "ms_first_token_to_sentence_boundary": _mono_delta(llm1, fsb),
        "ms_sentence_boundary_to_tts_request": _mono_delta(fsb, tts0),
        "ms_tts_request_to_first_audio_byte": _mono_delta(tts0, aud0),
        "ms_first_audio_to_playback_complete": _mono_delta(aud0, pb),
        "ms_speech_end_to_first_audio_byte": _mono_delta(v_end, aud0),
    }
    return out


def log_turn_waterfall(session: Any, *, turn: int) -> None:
    if not getattr(voice_settings, "VOICE_LATENCY_WATERFALL_ENABLED", True):
        return
    wf = getattr(session, "_latency_waterfall", None)
    if not wf:
        return
    deltas = build_waterfall_deltas(wf)
    e2e = deltas.get("ms_speech_end_to_first_audio_byte")
    if isinstance(e2e, int) and e2e >= 0:
        record_rolling_e2e_ms(float(e2e))
    bi = wf.get("barge_in_from_bot_start_ms")
    if isinstance(bi, int) and bi >= 0:
        record_rolling_barge_reaction_ms(float(bi))

    p50, p95 = _p50_p95(_rolling_e2e_ms)
    bp50, bp95 = _p50_p95(_rolling_barge_ms)

    payload = {
        "schema": wf.get("schema", "turn_waterfall_v2"),
        "session_id": str(getattr(session, "session_id", "")),
        "turn": int(turn),
        "stt_partial_proxy_ms": wf.get("stt_partial_proxy_ms"),
        "stt_mode": wf.get("stt_mode"),
        "mic_last_chunk_mono": getattr(session, "_wf_mic_last_chunk_mono", None),
        "events_mono": {k: v for k, v in wf.items() if k.endswith("_mono")},
        "deltas_ms": deltas,
        "rolling_e2e_p50_ms": p50,
        "rolling_e2e_p95_ms": p95,
        "rolling_barge_p50_ms": bp50,
        "rolling_barge_p95_ms": bp95,
    }
    log.info(
        "turn.waterfall",
        payload_json=json.dumps(payload, default=str),
        payload=payload,
    )


def _log_turn_latency_summary_flat(
    session: Any,
    *,
    turn: int,
    turn_wall_ms: int,
    llm_first_token_ms: Optional[int],
    pipeline: Dict[str, Any],
    wf: Optional[Dict[str, Any]],
    deltas: Dict[str, Any],
) -> None:
    """
    One grep-friendly line per turn (event: turn.latency_summary) for local measurement.
    Filter: `turn.latency_summary` or `grep latency_summary` on uvicorn stdout.
    """
    if not getattr(voice_settings, "VOICE_LATENCY_WATERFALL_ENABLED", True):
        return
    stt_http = wf.get("stt_partial_proxy_ms") if wf else None
    log.info(
        "turn.latency_summary",
        session_id=str(getattr(session, "session_id", "")),
        turn=int(turn),
        wall_ms=int(turn_wall_ms),
        llm_first_token_ms=llm_first_token_ms,
        e2e_speech_end_to_first_audio_ms=deltas.get("ms_speech_end_to_first_audio_byte"),
        ingest_ms=pipeline.get("ingest"),
        stt_ms=pipeline.get("stt"),
        gen_lock_wait_ms=pipeline.get("generation_lock_wait"),
        pre_llm_stream_ms=pipeline.get("turn_start_to_llm_stream"),
        stt_http_ttfb_ms=stt_http,
        ms_ingest_to_stt_final=deltas.get("ms_ingest_to_stt_final"),
        ms_stt_to_classifier=deltas.get("ms_stt_final_to_classifier"),
        ms_classifier_to_llm=deltas.get("ms_classifier_to_llm_start"),
        ms_llm_to_first_token=deltas.get("ms_llm_start_to_first_token"),
        ms_token_to_clause_end=deltas.get("ms_first_token_to_sentence_boundary"),
        ms_clause_to_tts_request=deltas.get("ms_sentence_boundary_to_tts_request"),
        ms_tts_request_to_first_byte=deltas.get("ms_tts_request_to_first_audio_byte"),
        stream_to_first_tts_byte_ms=getattr(session, "_latency_first_tts_byte_offset_ms", None),
    )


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
    wf_pre: Optional[Dict[str, Any]] = getattr(session, "_latency_waterfall", None)
    deltas_pre: Dict[str, Any] = (
        build_waterfall_deltas(wf_pre) if wf_pre else {}
    )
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
    _log_turn_latency_summary_flat(
        session,
        turn=turn,
        turn_wall_ms=turn_wall_ms,
        llm_first_token_ms=llm_first_token_ms,
        pipeline=pipeline,
        wf=wf_pre,
        deltas=deltas_pre,
    )
    log_turn_waterfall(session, turn=turn)
    clear_pipeline_ms(session)
    if hasattr(session, "_latency_waterfall"):
        try:
            delattr(session, "_latency_waterfall")
        except Exception:
            pass
