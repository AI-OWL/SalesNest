"""Course title resolution for library wizard → Hatch persist."""

from app.features.company_dna.library_course_hatch_persist import (
    _resolve_persist_course_title,
    resolve_user_course_title,
    title_from_wizard_brief,
)
from app.features.company_dna.schemas import LibraryCourseGenResponse


def test_title_from_wizard_brief_course_line():
    brief = "Course: My Custom Ramp\nGoal: close faster"
    assert title_from_wizard_brief(brief) == "My Custom Ramp"


def test_title_from_wizard_brief_program_title_without_dash():
    brief = "Program title: Enterprise Onboarding\nOutcome: ramp in 30 days"
    assert title_from_wizard_brief(brief) == "Enterprise Onboarding"


def test_resolve_user_course_title_prefers_explicit_form_field():
    brief = "Course: Brief Name\nOutcome: something else"
    assert (
        resolve_user_course_title(
            user_course_title="Admin Typed Name",
            creation_brief=brief,
        )
        == "Admin Typed Name"
    )


def test_resolve_persist_course_title_prefers_user_over_llm():
    outline = LibraryCourseGenResponse(
        course_title="LLM Generated Enablement Sprint",
        course_description="desc",
        modules=[],
    )
    assert (
        _resolve_persist_course_title(
            outline,
            creation_brief="Goal: x",
            user_course_title="Rep Onboarding Q3",
        )
        == "Rep Onboarding Q3"
    )


def test_resolve_persist_course_title_falls_back_to_brief_when_no_form_field():
    outline = LibraryCourseGenResponse(
        course_title="LLM Generated Enablement Sprint",
        course_description="desc",
        modules=[],
    )
    assert (
        _resolve_persist_course_title(
            outline,
            creation_brief="Course: Wizard Course Name\nGoal: x",
        )
        == "Wizard Course Name"
    )


def test_resolve_persist_course_title_uses_llm_when_no_user_title():
    outline = LibraryCourseGenResponse(
        course_title="LLM Generated Enablement Sprint",
        course_description="desc",
        modules=[],
    )
    assert (
        _resolve_persist_course_title(outline, creation_brief="Goal: only goals here")
        == "LLM Generated Enablement Sprint"
    )
