from datetime import datetime, timezone
from uuid import uuid4

from app.features.client_compat.routes import _aggregate_call_profile


class _Query:
    def __init__(self, *, first=None, rows=None):
        self._first = first
        self._rows = rows or []

    def join(self, *_args, **_kwargs):
        return self

    def filter(self, *_args, **_kwargs):
        return self

    def order_by(self, *_args, **_kwargs):
        return self

    def limit(self, *_args, **_kwargs):
        return self

    def first(self):
        return self._first

    def all(self):
        return self._rows


class _Db:
    def __init__(self, aggregate, rows):
        self._queries = iter((_Query(first=aggregate), _Query(rows=rows)))

    def query(self, *_args, **_kwargs):
        return next(self._queries)


def _session_row(*, feedback):
    return (
        uuid4(),
        datetime(2026, 10, 11, 15, 30, tzinfo=timezone.utc),
        480,
        {"scenario_title": "Discovery practice"},
        82,
        84,
        76,
        81,
        79,
        feedback,
        ["Clear opening"],
        ["Pause after the price"],
    )


def test_call_profile_exposes_audio_metrics_per_session():
    feedback = {
        "metrics": {
            "audio": {"estimated_wpm": 148, "filler_word_count": 3},
            "audio_scores": {
                "vocal_confidence": 86,
                "energy_enthusiasm": 80,
                "speaking_pace": 91,
                "filler_words": 88,
                "pause_quality": 78,
                "overall_vocal": 85,
            },
        }
    }
    result = _aggregate_call_profile(
        _Db((84, 76, 81, 79, 82, 1), [_session_row(feedback=feedback)]),
        str(uuid4()),
    )

    assert result["voice"]["sessions_with_audio"] == 1
    assert result["voice"]["avg_wpm"] == 148
    assert result["voice"]["scores"]["overall_vocal"] == 85
    assert result["sessions"][0]["title"] == "Discovery practice"
    assert result["sessions"][0]["has_audio"] is True
    assert result["sessions"][0]["filler_count"] == 3
    assert result["sessions"][0]["next_steps"] == []
    assert result["sessions"][0]["better_lines"] == []


def test_call_profile_does_not_invent_audio_scores_from_transcript_dimensions():
    result = _aggregate_call_profile(
        _Db((84, 76, 81, 79, 82, 1), [_session_row(feedback={"metrics": {}})]),
        str(uuid4()),
    )

    assert result["dimensions"]["tonality"] == 84
    assert result["voice"] is None
    assert result["sessions"][0]["has_audio"] is False
    assert result["sessions"][0]["scores"] == {}
