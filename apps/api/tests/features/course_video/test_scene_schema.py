"""Unit tests for course video scene contracts."""

from app.features.course_video.schemas.scenes import VideoScript


def test_video_script_roundtrip():
    raw = {
        "version": "1",
        "module_id": "00000000-0000-0000-0000-000000000001",
        "module_title": "ICP Basics",
        "brand_accent": "#22D3EE",
        "scenes": [
            {
                "id": "scene_01",
                "type": "title",
                "phase": "hook",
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
                "type": "role_play",
                "phase": "application",
                "narration": "Watch how a rep opens on the buyer world first.",
                "duration_hint_seconds": 8,
                "visuals": {
                    "kind": "role_play",
                    "setting": "Discovery",
                    "beat": "Lead with their world",
                    "left": {
                        "name": "Alex",
                        "role": "rep",
                        "line": "What changed that made this a priority?",
                    },
                    "right": {
                        "name": "Jordan",
                        "role": "buyer",
                        "line": "Our ramp is too slow this quarter.",
                    },
                },
            },
            {
                "id": "scene_03",
                "type": "glimpse",
                "phase": "deep_dive",
                "narration": "The aha is diagnose before you prescribe.",
                "duration_hint_seconds": 6,
                "visuals": {
                    "kind": "glimpse",
                    "headline": "Diagnose first",
                    "character_name": "Alex",
                    "character_role": "rep",
                    "thought": "Ask before pitching features.",
                    "action": "Pauses on the discovery question",
                },
            },
            {
                "id": "scene_04",
                "type": "recap",
                "phase": "synthesis",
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
    assert props["scenes"][1]["visuals"]["kind"] == "role_play"
    assert props["scenes"][0]["phase"] == "hook"
    assert len(script.scenes) == 4
