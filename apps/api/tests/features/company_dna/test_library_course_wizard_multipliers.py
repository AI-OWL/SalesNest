"""Wizard selections scale library outlines; Company Information stays the source."""

from app.features.company_dna.library_course_gen import (
    _DNA_PRIMARY,
    _difficulty_prompt_block,
    _format_pref_prompt_block,
    _scope_prompt_block,
)
from app.features.company_dna.library_course_grounding import (
    SOURCE_PRIORITY,
    sanitize_improved_text,
    split_company_vs_web,
)
from app.features.company_dna.library_course_wizard import (
    coerce_approved_outline,
    derive_structure_counts,
)
from app.features.company_dna.schemas import (
    LibraryCourseGenResponse,
    LibraryCourseLessonOutline,
    LibraryCourseModuleOutline,
)
from app.features.hatch_courses.course_pedagogy import normalize_course_difficulty


def test_difficulty_normalizes_unknown_to_standard():
    assert normalize_course_difficulty("advanced") == "advanced"
    assert normalize_course_difficulty("FOUNDATIONAL") == "foundational"
    assert normalize_course_difficulty("expert") == "standard"
    assert normalize_course_difficulty("") == "standard"


def test_outline_prompts_keep_dna_primary_and_wizard_as_multipliers():
    assert "primary source" in _DNA_PRIMARY.lower()
    foundational = _difficulty_prompt_block("foundational").lower()
    advanced = _difficulty_prompt_block("advanced").lower()
    assert "foundational" in foundational and "define terms" in foundational
    assert "advanced" in advanced and "judgment" in advanced
    scope = _scope_prompt_block(5, 2, 8).lower()
    assert "length multiplier" in scope
    assert "exactly 5 modules" in scope
    assert "exactly 2 lesson" in scope
    mixed = _format_pref_prompt_block("mixed").lower()
    assert "knowledge checks" in mixed and "live practice" in mixed and "written" in mixed
    assert "recall" in _format_pref_prompt_block("quiz").lower()
    assert "voice conversation" in _format_pref_prompt_block("roleplay").lower()
    assert "written" in _format_pref_prompt_block("drill").lower()


def test_library_outline_prompts_use_role_hard_constraints():
    from app.prompts.loader import render_prompt

    one = render_prompt(
        "hatch/generation/library_outline_one_shot.j2",
        {
            "module_rule": "EXACTLY 5 MODULES",
            "lesson_rule": "EXACTLY 3 LESSON TOPICS per module",
            "scope_block": "ADMIN SCOPE test",
        },
    )
    assert "0. ROLE" in one and "HARD CONSTRAINTS" in one
    assert "EXACTLY 5 MODULES" in one
    sk = render_prompt(
        "hatch/generation/library_outline_skeleton.j2",
        {"module_rule": "EXACTLY 4 modules", "scope_block": "scope"},
    )
    assert "HARD CONSTRAINTS" in sk and "no lessons" in sk.lower()
    fill = render_prompt(
        "hatch/generation/library_outline_fill_lessons.j2",
        {"lesson_rule": "EXACTLY 3 lesson topics per module", "scope_block": "scope"},
    )
    assert "HARD CONSTRAINTS" in fill and "SAME" in fill


def test_derive_structure_counts_by_format():
    outline = LibraryCourseGenResponse(
        course_title="Ramp",
        modules=[
            LibraryCourseModuleOutline(
                title="M1",
                lessons=[LibraryCourseLessonOutline(title="L1")],
            ),
            LibraryCourseModuleOutline(
                title="M2",
                lessons=[
                    LibraryCourseLessonOutline(title="L2"),
                    LibraryCourseLessonOutline(title="L3"),
                ],
            ),
        ],
    )
    mixed = derive_structure_counts(outline, "mixed")
    assert mixed["course_count"] == 1
    assert mixed["module_count"] == 2
    assert mixed["lesson_count"] == 3
    assert mixed["quiz_count"] == 2
    assert mixed["cert_count"] == 2
    quiz = derive_structure_counts(outline, "quiz")
    assert quiz["quiz_count"] == 2 and quiz["cert_count"] == 2
    roleplay = derive_structure_counts(outline, "roleplay")
    assert roleplay["quiz_count"] == 2 and roleplay["cert_count"] == 2


def test_source_priority_prefers_company_information():
    assert "Company Information is the primary source" in SOURCE_PRIORITY
    assert "secondary" in SOURCE_PRIORITY.lower()


def test_sanitize_improved_text_strips_meta_and_markdown():
    raw = "Here is an improved version:\n**Run discovery** on live calls."
    out = sanitize_improved_text(raw, field="goal", fallback="fallback")
    assert "as an ai" not in out.lower()
    assert "**" not in out
    assert "Run discovery" in out
    assert (
        sanitize_improved_text("As an AI I cannot help", field="goal", fallback="Keep this")
        == "Keep this"
    )


def test_split_company_vs_web():
    company, web = split_company_vs_web(
        "COMPANY: Acme\nPRODUCT: Widget\n\nWEB / MARKET INTELLIGENCE:\nmarket notes"
    )
    assert "Acme" in company
    assert "WEB / MARKET" in web


def test_coerce_approved_outline_validates_modules():
    assert coerce_approved_outline(None) is None
    assert coerce_approved_outline({"modules": []}) is None
    ok = coerce_approved_outline(
        {
            "course_title": "X",
            "modules": [{"title": "A", "lessons": [{"title": "B", "type": "reading"}]}],
        }
    )
    assert ok is not None
    assert ok.course_title == "X"
    assert ok.modules[0].title == "A"
    assert ok.modules[0].lessons[0].title == "B"
