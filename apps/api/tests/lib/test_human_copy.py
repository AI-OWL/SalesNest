from app.lib.human_copy import (
    humanize_course_label,
    humanize_generated_payload,
    sanitize_library_course_start_inputs,
)


def test_humanize_course_label_strips_dashes():
    assert humanize_course_label("Discovery — core skills") == "Discovery. core skills"
    assert humanize_course_label("Follow-up calls") == "Follow up calls"


def test_sanitize_library_course_start_inputs():
    out = sanitize_library_course_start_inputs(
        wizard_brief="Goal: Follow-up\nCourse: Discovery — skills",
        user_course_title="My course — draft",
        extract_goals=["objection-handling"],
    )
    assert "Follow up" in out["wizard_brief"]
    assert out["user_course_title"] == "My course. draft"
    assert out["extract_goals"] == ["objection handling"]


def test_humanize_generated_payload_nested():
    raw = {"title": "Read — intro", "moments": [{"text": "Point-one"}]}
    out = humanize_generated_payload(raw)
    assert out["title"] == "Read. intro"
    assert out["moments"][0]["text"] == "Point one"
