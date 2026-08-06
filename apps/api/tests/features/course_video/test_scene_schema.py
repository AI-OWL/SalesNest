"""Unit tests for course video scene contracts."""

from app.features.course_video.schemas.scenes import VideoScript


def test_video_script_roundtrip():
    raw = {
        "version": "1",
        "module_id": "00000000-0000-0000-0000-000000000001",
        "module_title": "ICP Basics",
        "brand_accent": "#2563EB",
        "scenes": [
            {
                "id": "scene_01",
                "type": "title",
                "narration": "Welcome to ICP basics for your sales team.",
                "duration_hint_seconds": 6,
                "visuals": {
                    "kind": "title",
                    "headline": "ICP Basics",
                    "subhead": "Know who you sell to",
                },
            },
            {
                "id": "scene_02",
                "type": "bullets",
                "narration": "Focus on industry, size, and pain.",
                "duration_hint_seconds": 8,
                "visuals": {
                    "kind": "bullets",
                    "headline": "ICP dimensions",
                    "bullets": ["Industry", "Company size", "Core pain"],
                },
            },
            {
                "id": "scene_03",
                "type": "recap",
                "narration": "Use this on your next discovery call.",
                "duration_hint_seconds": 6,
                "visuals": {
                    "kind": "recap",
                    "headline": "Takeaways",
                    "takeaways": ["Qualify tightly", "Speak their pain"],
                },
            },
        ],
    }
    script = VideoScript.model_validate(raw)
    props = script.to_remotion_props()
    assert props["scenes"][0]["visuals"]["kind"] == "title"
    assert len(script.scenes) == 3
