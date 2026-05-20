"""New-hire onboarding course template."""

from app.features.hatch_courses.new_hire_course import (
    NEW_HIRE_MODULE_SPECS,
    default_content_types_for_title,
    new_hire_module_manifest,
    new_hire_static_course_template,
    resolve_course_profile,
)


def test_new_hire_has_thirteen_modules():
    assert len(NEW_HIRE_MODULE_SPECS) == 13
    assert len(new_hire_module_manifest()) == 13
    template = new_hire_static_course_template()
    assert len(template["modules"]) == 13


def test_each_module_has_assessment_flow():
    for spec in NEW_HIRE_MODULE_SPECS:
        flow = spec["default_content_types"]
        assert flow[0] == "intro"
        assert flow[-3:] == ["module_assessment", "module_assessment_report", "complete"]
        has_learning = "read" in flow or any(
            b.startswith("read_company_") or b.startswith("read_role_") for b in flow
        )
        assert has_learning
        assert "quiz" in flow


def test_company_dna_default_flow():
    flow = default_content_types_for_title("Company DNA")
    assert flow is not None
    assert flow[0] == "intro"
    assert "read_company_who_we_are" in flow
    assert "read_company_mission_values" in flow
    assert "module_assessment" in flow


def test_role_and_impact_default_flow():
    flow = default_content_types_for_title("Your Role and Impact")
    assert flow is not None
    assert "read_role_understanding" in flow
    assert "read_role_performance" in flow
    assert "module_assessment" in flow


def test_resolve_course_profile():
    assert resolve_course_profile(library_audience="new_hire") == "new_hire"
    assert resolve_course_profile(library_audience="legacy") == "legacy"
    assert resolve_course_profile(explicit="legacy") == "legacy"
