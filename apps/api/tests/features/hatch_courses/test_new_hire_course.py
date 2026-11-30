"""New-hire onboarding course template."""

from app.features.hatch_courses.new_hire_course import (
    NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS,
    NEW_HIRE_MODULE_SPECS,
    default_content_types_for_title,
    new_hire_canonical_tail,
    new_hire_module_manifest,
    new_hire_static_course_template,
    resolve_course_profile,
    validate_new_hire_module_flow,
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
        order = spec["order_index"]
        if order in NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS:
            assert "module_practice_call" in flow
            validate_new_hire_module_flow(flow, order_index=order, module_title=spec["title"])
        has_learning = "read" in flow or any(
            b.startswith("read_company_")
            or b.startswith("read_role_")
            or b.startswith("read_icp_")
            or b.startswith("read_pitch_")
            or b.startswith("read_discovery_")
            or b.startswith("read_solutions_")
            or b.startswith("read_objection_")
            or b.startswith("read_close_")
            or b.startswith("read_voicemail_")
            or b.startswith("read_followup_")
            or b.startswith("read_mindset_")
            or b.startswith("read_advanced_")
            or b.startswith("read_live_")
            for b in flow
        )
        assert has_learning
        assert "quiz" in flow


def test_company_dna_default_flow():
    flow = default_content_types_for_title("Company Information")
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


def test_icp_default_flow():
    flow = default_content_types_for_title("Understanding Your ICP")
    assert flow is not None
    assert "read_icp_prospect" in flow
    assert "read_icp_motivations" in flow
    assert "read_icp_communication" in flow
    assert "read_icp_personality_conscientious" in flow
    assert "read_icp_personality_steady" in flow
    assert "activity_qualification_funnel" in flow
    assert "module_assessment" in flow


def test_pitch_default_flow():
    flow = default_content_types_for_title("Your Pitch")
    assert flow is not None
    assert "read_pitch_structure" in flow
    assert "activity_pitch_judge" in flow
    assert "activity_so_what" in flow
    assert "read_pitch_customer_focus" in flow
    assert "module_assessment" in flow


def test_discovery_default_flow():
    flow = default_content_types_for_title("Discovery")
    assert flow is not None
    assert "read_discovery_purpose" in flow
    assert "read_discovery_flow" in flow
    assert "module_assessment" in flow


def test_registry_dna_backed_modules():
    from hatch.new_hire_bundles.registry import is_dna_backed_module

    assert is_dna_backed_module("Company Information")
    assert is_dna_backed_module("Discovery")
    assert is_dna_backed_module("Mindset and Performance")
    assert is_dna_backed_module("Live Readiness")
    assert not is_dna_backed_module("Conversation Arena")


def test_sales_ramp_blocks_in_manifest():
    from app.features.hatch_courses.course_manifest import VALID_BLOCK_TYPES

    assert "read_discovery_purpose" in VALID_BLOCK_TYPES
    assert "read_live_mock" in VALID_BLOCK_TYPES


def test_resolve_course_profile():
    assert resolve_course_profile(library_audience="new_hire") == "new_hire"
    assert resolve_course_profile(library_audience="legacy") == "legacy"
    assert resolve_course_profile(explicit="legacy") == "legacy"
