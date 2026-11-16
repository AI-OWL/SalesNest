"""Wizard selections scale library outlines; Company Information stays the source."""

from app.features.company_dna.library_course_gen import (
    _DNA_PRIMARY,
    _difficulty_prompt_block,
    _format_pref_prompt_block,
    _scope_prompt_block,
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
    assert "call scenario" in _format_pref_prompt_block("roleplay").lower()
    assert "written" in _format_pref_prompt_block("drill").lower()
