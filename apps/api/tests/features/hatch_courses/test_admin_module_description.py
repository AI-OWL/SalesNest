"""Admin add-module descriptions must drive generation, not DNA title templates."""

from app.features.hatch_courses.ai_content_generator import (
    _resolve_canned_module_purpose,
    _screen_context_section,
)
from app.features.hatch_courses.course_pedagogy import (
    admin_subject_text,
    attach_admin_authored_metadata,
    is_custom_add_module_shell,
    skips_dna_title_bundle,
)


def test_attach_admin_authored_copies_description_into_creation_brief():
    meta = attach_admin_authored_metadata(
        {}, description="Teach mid-funnel pricing without discounting."
    )
    assert meta["admin_authored"] is True
    assert meta["creation_brief"] == "Teach mid-funnel pricing without discounting."


def test_attach_admin_authored_does_not_override_wizard_pedagogy():
    meta = attach_admin_authored_metadata(
        {"pedagogy": "sales_ramp", "creation_brief": "Course-level brief"},
        description="Module-level note",
    )
    assert meta.get("admin_authored") is not True
    assert meta["creation_brief"] == "Course-level brief"
    assert skips_dna_title_bundle(meta) is True


def test_custom_seven_screen_shell_with_description_skips_dna_bundle():
    assert (
        is_custom_add_module_shell(
            description="Walk a CFO through TCO without discounting.",
            block_flow=[
                "intro",
                "read",
                "quiz",
                "activity_so_what",
                "module_assessment",
                "module_assessment_report",
                "complete",
            ],
        )
        is True
    )
    assert (
        is_custom_add_module_shell(
            description="Walk a CFO through TCO without discounting.",
            block_flow=["intro", "read_company", "quiz", "complete"],
        )
        is False
    )


def test_admin_subject_combines_description_and_lesson_topics():
    text = admin_subject_text(
        "Handle CFO stall on budget timing.",
        {
            "creation_brief": "Handle CFO stall on budget timing.",
            "lesson_topics": ["Budget stall", "Next step"],
        },
    )
    assert "Handle CFO stall on budget timing." in text
    assert "Budget stall" in text


def test_canned_purpose_skipped_when_admin_described_the_module():
    assert (
        _resolve_canned_module_purpose("Discovery", admin_subject="Price without discounting")
        is None
    )
    assert _resolve_canned_module_purpose("Discovery", admin_subject="") is not None


def test_fallback_briefs_cover_block_flow():
    from uuid import uuid4

    from app.features.hatch_courses.ai_content_generator import ContentGenerator, _ModuleGenPlan

    plan = _ModuleGenPlan(
        id=uuid4(),
        title="CFO TCO",
        description="Walk a CFO through a 3-year TCO model without discounting.",
        block_flow=["intro", "read", "quiz"],
        source_document=None,
        has_milestone_call=False,
        has_assessment_quiz=False,
        module_metadata={},
    )
    briefs = ContentGenerator._fallback_briefs(plan)
    assert [b["block_type"] for b in briefs] == ["intro", "read", "quiz"]
    assert "TCO" in briefs[0]["key_points"][0]


def test_screen_writer_prompt_puts_admin_description_above_company_dna():
    section = _screen_context_section(
        company_context="Acme sells widgets to VP Sales.",
        source_document=None,
        admin_subject="Teach reps to walk a CFO through a 3-year TCO model without offering discount.",
    )
    assert "ADMIN MODULE DESCRIPTION" in section
    assert "3-year TCO model" in section
    assert section.index("ADMIN MODULE DESCRIPTION") < section.index("COMPANY CONTEXT")
    assert "not to change the topic" in section


def test_screen_writer_includes_course_prior_material():
    section = _screen_context_section(
        company_context="Acme sells widgets.",
        source_document=None,
        admin_subject="Test what reps learned.",
        course_prior_material="COURSE TITLE: Ramp\nWHAT THIS COURSE HAS ALREADY COVERED:\n- Discovery: MEDDIC pain questions",
    )
    assert "WHAT THIS COURSE HAS ALREADY COVERED" in section
    assert "MEDDIC" in section
    assert "ADMIN MODULE DESCRIPTION" in section
