"""Per-lesson video pairing helpers."""

from app.features.course_video.lesson_targets import ensure_video_before_each_read_in_flow


def test_ensure_video_before_each_read():
    flow = ["intro", "read", "read", "quiz", "complete"]
    out = ensure_video_before_each_read_in_flow(flow)
    assert out == [
        "intro",
        "lesson_video",
        "read",
        "lesson_video",
        "read",
        "quiz",
        "complete",
    ]


def test_idempotent_when_videos_already_present():
    flow = ["intro", "lesson_video", "read", "lesson_video", "read", "quiz"]
    out = ensure_video_before_each_read_in_flow(flow)
    assert out == [
        "intro",
        "lesson_video",
        "read",
        "lesson_video",
        "read",
        "quiz",
    ]


def test_read_star_types():
    flow = ["intro", "read_personality_types", "read", "complete"]
    out = ensure_video_before_each_read_in_flow(flow)
    assert out[1] == "lesson_video"
    assert out[2] == "read_personality_types"
    assert out[3] == "lesson_video"
    assert out[4] == "read"
