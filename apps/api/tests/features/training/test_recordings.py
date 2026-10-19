from uuid import uuid4

import pytest

from app.features.training.recordings import (
    RECORDINGS_GCS_BUCKET,
    RecordingError,
    RecordingSession,
    build_replay_moments,
    build_timeline,
    can_listen,
    extension_for,
    resolve_recording_store,
)

T0 = 1_760_000_000_000


def _rows():
    return [
        {
            "speaker": "ai",
            "text": "Hello, who is this?",
            "started_at_ms": T0 + 1000,
            "ended_at_ms": T0 + 2500,
        },
        {
            "speaker": "user",
            "text": "Hi, it's Sam from Riverside Realty.",
            "started_at_ms": T0 + 3000,
            "ended_at_ms": T0 + 5000,
        },
        {
            "speaker": "ai",
            "text": "Honestly your commission seems way too high for this market.",
            "started_at_ms": T0 + 5600,
            "ended_at_ms": T0 + 9000,
        },
        {
            "speaker": "user",
            "text": "Well, that's just what we charge, everybody charges that.",
            "started_at_ms": T0 + 9500,
            "ended_at_ms": T0 + 12000,
        },
        {
            "speaker": "ai",
            "text": "And I'm not sure I want to list before spring.",
            "started_at_ms": T0 + 12600,
            "ended_at_ms": T0 + 15000,
        },
        {
            "speaker": "user",
            "text": "Spring buyers pay more, but listing now means less competition on your street.",
            "started_at_ms": T0 + 15500,
            "ended_at_ms": T0 + 20000,
        },
    ]


def test_exact_timeline_offsets_from_recording_start():
    timeline, approximate = build_timeline(
        _rows(), recording_started_at_ms=T0 + 500, duration_ms=21000
    )
    assert approximate is False
    assert timeline[0]["start_ms"] == 500
    assert timeline[2]["start_ms"] == 5100
    assert timeline[-1]["end_ms"] == 19500


def test_timeline_without_turn_times_is_approximate_and_fits_duration():
    rows = [{"speaker": r["speaker"], "text": r["text"]} for r in _rows()]
    timeline, approximate = build_timeline(rows, recording_started_at_ms=None, duration_ms=30000)
    assert approximate is True
    assert all(a["end_ms"] <= b["start_ms"] for a, b in zip(timeline, timeline[1:]))
    assert timeline[-1]["end_ms"] <= 30000


def test_missed_objection_clip_spans_buyer_line_and_rep_answer():
    timeline, _ = build_timeline(_rows(), recording_started_at_ms=T0, duration_ms=21000)
    moments = build_replay_moments(
        timeline,
        objections=[
            {
                "objection": "Commission is too high",
                "overcome": False,
                "rep_response": "that's just what we charge",
                "better_response": "Let me show you what that fee buys you in days on market.",
            },
            {
                "objection": "Not sure about listing before spring",
                "overcome": True,
                "rep_response": "listing now means less competition on your street",
            },
        ],
        coaching=[
            {
                "user_said": "Well, that's just what we charge, everybody charges that.",
                "what_was_wrong": "You defended the fee instead of showing value.",
                "better_approach": "Anchor on net proceeds.",
            }
        ],
        duration_ms=21000,
    )
    assert [m["status"] for m in moments] == ["missed", "handled"]
    missed = moments[0]
    assert missed["buyer_line"].startswith("Honestly your commission")
    assert missed["rep_line"].startswith("Well, that's just")
    assert missed["start_ms"] == 5600 - 600
    assert missed["end_ms"] == 12000 + 400
    assert missed["why"] == "You defended the fee instead of showing value."
    assert missed["better_line"].startswith("Let me show you")
    assert missed["rep_start_ms"] == 9500 - 300
    assert [m["id"] for m in moments] == ["m1", "m2"]


def test_coaching_line_without_objection_becomes_its_own_moment():
    timeline, _ = build_timeline(_rows(), recording_started_at_ms=T0, duration_ms=21000)
    moments = build_replay_moments(
        timeline,
        objections=[],
        coaching=[
            {
                "user_said": "Hi, it's Sam from Riverside Realty.",
                "what_was_wrong": "No reason for the call.",
            }
        ],
        duration_ms=21000,
    )
    assert len(moments) == 1
    assert moments[0]["kind"] == "coaching"
    assert moments[0]["buyer_line"] == "Hello, who is this?"


def test_store_choice_and_content_types():
    assert resolve_recording_store("", on_gcp=False) == ("local", "")
    assert resolve_recording_store("", on_gcp=True) == ("gcs", RECORDINGS_GCS_BUCKET)
    assert resolve_recording_store("custom", on_gcp=False) == ("gcs", "custom")
    assert extension_for("audio/webm;codecs=opus") == "webm"
    assert extension_for("audio/mp4") == "m4a"
    with pytest.raises(RecordingError):
        extension_for("video/mp4")


def test_only_owner_or_same_org_admin_can_listen():
    owner, org = uuid4(), uuid4()
    session = RecordingSession(
        session_id=uuid4(), owner_id=owner, owner_org_id=org, metadata={}, duration_seconds=0
    )
    assert can_listen(viewer_id=owner, viewer_is_admin=False, viewer_org_ids=set(), session=session)
    assert can_listen(
        viewer_id=uuid4(), viewer_is_admin=True, viewer_org_ids={org}, session=session
    )
    assert not can_listen(
        viewer_id=uuid4(), viewer_is_admin=False, viewer_org_ids={org}, session=session
    )
    assert not can_listen(
        viewer_id=uuid4(), viewer_is_admin=True, viewer_org_ids={uuid4()}, session=session
    )
