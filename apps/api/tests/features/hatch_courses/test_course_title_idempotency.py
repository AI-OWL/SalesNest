"""Course title normalization for idempotent draft creation."""

from app.features.hatch_courses.course_title_key import course_title_match_key


def test_course_title_match_key_collapses_whitespace_and_case():
    assert course_title_match_key("AI OWL Sales Ramp") == course_title_match_key(
        "  ai owl   sales ramp  "
    )


def test_course_title_match_key_empty():
    assert course_title_match_key("") == ""
    assert course_title_match_key(None) == ""
    assert course_title_match_key("   ") == ""
