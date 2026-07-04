"""Activity payload validation during content generation."""

from __future__ import annotations

from app.features.hatch_courses.activity_payload_coerce import coerce_activity_payload
from app.features.hatch_courses.ai_content_generator import (
    _activity_payload_valid,
    _get_placeholder,
)


def test_coerce_pitch_judge_aliases():
    raw = {
        "items": [
            {"quote": "We help teams ramp faster.", "strong": True, "feedback": "Outcome-led."},
            {"pitch": "We have 200 integrations.", "isStrong": False},
        ]
    }
    coerced = coerce_activity_payload("activity_pitch_judge", raw)
    assert _activity_payload_valid("activity_pitch_judge", coerced)
    assert len(coerced["pitches"]) == 2
    assert coerced["pitches"][0]["isStrong"] is True


def test_coerce_rejects_guided_practice_shape():
    wrong = {
        "title": "Guided Practice",
        "learningContentItems": ["buyer pushes back on price"],
        "sections": [{"heading": "The rep practices:", "items": ["respond clearly"], "body": ""}],
    }
    coerced = coerce_activity_payload("activity_pitch_judge", wrong)
    assert coerced == {}
    assert not _activity_payload_valid("activity_pitch_judge", coerced)


def test_coerce_unwraps_block_type_key():
    inner = {"pitches": [{"text": "Hello", "isStrong": True}]}
    wrapped = {"activity_pitch_judge": inner}
    coerced = coerce_activity_payload("activity_pitch_judge", wrapped)
    assert coerced["pitches"][0]["text"] == "Hello"


def test_placeholder_falls_back_to_registry_example():
    payload = _get_placeholder("activity_pitch_judge", "Discovery")
    assert isinstance(payload.get("pitches"), list)
    assert len(payload["pitches"]) >= 1
