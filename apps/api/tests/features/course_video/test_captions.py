"""Caption alignment helpers (heuristic always; WhisperX optional)."""

from pathlib import Path

from app.features.course_video.adapters.captions import (
    align_words_with_audio,
    heuristic_word_timestamps,
)


def test_heuristic_word_timestamps_cover_duration():
    words = heuristic_word_timestamps("Hello sales world today", 4.0)
    assert len(words) == 4
    assert words[0].start >= 0
    assert words[-1].end <= 4.0 + 0.01
    assert words[0].word == "Hello"


def test_align_falls_back_when_audio_missing(monkeypatch):
    monkeypatch.setenv("COURSE_VIDEO_CAPTION_BACKEND", "whisperx")
    # Force settings reload path via getattr defaults — call with missing file
    words = align_words_with_audio("One two three", Path("/tmp/no-such-scene.wav"), 3.0)
    assert len(words) == 3
