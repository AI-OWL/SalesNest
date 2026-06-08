"""Unit tests for voice agent enhancements (latency, staged ack, LLM guards, echo guard)."""

import numpy as np
import pytest

from app.voice.audio import echo_guard
from app.voice.config import voice_settings
from app.voice.core import llm_client
from app.voice.core.latency_metrics import build_waterfall_deltas, wf_reset_for_new_user_utterance
from app.voice.persona import staged_ack


class _Sess:
    session_id = "t"
    turn_count = 3
    _staged_ack_last_turn = -99


def test_detect_training_stream_flush_fast_turn_smaller_chunk():
    text = "a" * 30 + ", and then we can talk about it more."
    i = llm_client.detect_training_stream_flush(text, min_chars=24, max_chars=72)
    assert i > 0


def test_anti_pattern_guard_appends():
    msgs = [{"role": "system", "content": "base"}]
    out = llm_client._maybe_append_anti_pattern_guard(msgs)  # noqa: SLF001
    assert "Voice anti-patterns" in out[0]["content"]


def test_staged_ack_prompt_not_every_turn():
    s = _Sess()
    s._staged_ack_last_turn = 2  # noqa: SLF001
    assert not staged_ack.should_inject_prompt_ack(s, "this is a longer user utterance here")


def test_waterfall_deltas_smoke():
    class S:
        session_id = "x"

    s = S()
    wf_reset_for_new_user_utterance(s)
    wf = s._latency_waterfall  # noqa: SLF001
    import time

    t0 = time.monotonic()
    wf["vad_speech_end_mono"] = t0
    wf["ingest_enter_mono"] = t0 + 0.01
    wf["stt_final_mono"] = t0 + 0.05
    wf["classifier_done_mono"] = t0 + 0.06
    wf["llm_stream_start_mono"] = t0 + 0.07
    wf["llm_first_token_mono"] = t0 + 0.12
    wf["first_sentence_boundary_mono"] = t0 + 0.14
    wf["first_tts_request_mono"] = t0 + 0.15
    wf["first_audio_byte_mono"] = t0 + 0.28
    wf["playback_complete_mono"] = t0 + 0.9
    d = build_waterfall_deltas(wf)
    assert d.get("ms_speech_end_to_first_audio_byte") is not None


def test_echo_guard_drop_high_correlation(monkeypatch):
    monkeypatch.setattr(voice_settings, "ECHO_CORRELATION_FILTER", True)
    monkeypatch.setattr(voice_settings, "ECHO_CORRELATION_MIN_SAMPLES", 100)
    monkeypatch.setattr(voice_settings, "ECHO_CORRELATION_THRESHOLD", 0.5)

    class S:
        pass

    s = S()
    n = 2000
    x = np.random.randint(-1000, 1000, n, dtype=np.int16)
    s._echo_bot_pcm_ring = bytearray(x.tobytes())  # noqa: SLF001
    assert echo_guard.should_drop_as_echo(s, x)


def test_echo_guard_disabled_by_default(monkeypatch):
    monkeypatch.setattr(voice_settings, "ECHO_CORRELATION_FILTER", False)
    x = np.zeros(2000, dtype=np.int16)

    class S:
        _echo_bot_pcm_ring = bytearray(x.tobytes())

    assert not echo_guard.should_drop_as_echo(S(), x)
