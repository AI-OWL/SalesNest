"""New-hire canonical tail (pilot modules only)."""

from app.features.hatch_courses.new_hire_course import (
    new_hire_canonical_tail,
    validate_new_hire_module_flow,
)


def test_discovery_pilot_tail_reorders_without_flattening_reads():
    messy = [
        "intro",
        "read_discovery_purpose",
        "read_discovery_examples",
        "read_discovery_practice_intro",
        "activity_linkedin_autopsy",
        "quiz",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    out = new_hire_canonical_tail(messy, order_index=5)
    assert "read_discovery_purpose" in out
    assert out.index("read_discovery_examples") < out.index("activity_linkedin_autopsy")
    assert out.index("activity_linkedin_autopsy") < out.index("quiz")
    assert out.index("quiz") < out.index("read_discovery_practice_intro")
    assert out.index("read_discovery_practice_intro") < out.index("module_practice_call")
    validate_new_hire_module_flow(out, order_index=5, module_title="Discovery")


def test_non_pilot_unchanged():
    flow = ["intro", "read_company_who_we_are", "quiz", "module_assessment", "complete"]
    assert new_hire_canonical_tail(flow, order_index=1) == flow
