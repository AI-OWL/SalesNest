"""Tutor mascot prompts live in apps/api/app/prompts/hatch/tutor/."""

from pathlib import Path

from app.prompts.coach.coach_voice import COACH_FULL_CONTRACT, COACH_PERSONA
from app.prompts.hatch.tutor.render import (
    senior_trainer_persona,
    tutor_chat_generation,
    tutor_chat_system,
)
from app.prompts.loader import prompts_root
from app.prompts.registry import PROMPT_CATALOG, PromptKey


def test_tutor_prompt_files_exist():
    root = prompts_root() / "hatch" / "tutor"
    expected = (
        "senior_trainer_persona.j2",
        "teacher_moves.j2",
        "voice_rules.j2",
        "chat_style.j2",
        "chat_system.j2",
        "chat_generation.j2",
        "practice_outcomes.j2",
        "quiz_feedback.j2",
        "quiz_explain.j2",
        "practice_react.j2",
        "example_why.j2",
        "README.md",
    )
    missing = [name for name in expected if not (root / name).is_file()]
    assert missing == [], f"missing tutor prompt files: {missing}"


def test_registry_points_at_tutor_folder():
    for key in (
        PromptKey.HATCH_TUTOR_PERSONA,
        PromptKey.HATCH_TUTOR_TEACHER_MOVES,
        PromptKey.HATCH_TUTOR_VOICE_RULES,
        PromptKey.HATCH_TUTOR_CHAT_SYSTEM,
        PromptKey.HATCH_TUTOR_CHAT_GENERATION,
        PromptKey.HATCH_TUTOR_QUIZ_EXPLAIN,
        PromptKey.HATCH_TUTOR_PRACTICE_REACT,
    ):
        rel = PROMPT_CATALOG[key]
        assert rel.startswith("hatch/tutor/"), rel
        assert (prompts_root() / rel).is_file(), rel


def test_persona_is_senior_trainer():
    persona = senior_trainer_persona()
    assert "senior sales trainer" in persona.lower()
    assert "psychology" in persona.lower()
    assert "motivate" in persona.lower()
    assert "appreciate" in persona.lower()
    assert "feature dump" in persona.lower()
    assert COACH_PERSONA == persona
    assert "senior sales trainer" in COACH_FULL_CONTRACT.lower()


def test_live_chat_system_composes_persona_and_grounding():
    system = tutor_chat_system()
    assert "SECTION 1 — GROUNDING" in system
    assert "DIFFERENT_EXAMPLE" in system
    assert "senior sales trainer" in system.lower()
    assert "feature dump" in system.lower()
    generation = tutor_chat_generation()
    assert "COMPANY_CONTEXT" in generation
    assert "DIFFERENT_EXAMPLE" in generation


def test_read_block_tutor_loads_from_folder():
    from app.features.hatch_learning.read_block_tutor import GENERATION_SYSTEM, TUTOR_SYSTEM

    assert TUTOR_SYSTEM == tutor_chat_system()
    assert GENERATION_SYSTEM == tutor_chat_generation()
    assert Path(prompts_root() / "hatch" / "tutor" / "chat_system.j2").is_file()


def test_tutor_chat_system_prompts_are_byte_identical_across_calls():
    """Situation stays in the user message so OpenAI prefix cache can hit."""
    a = tutor_chat_system()
    b = tutor_chat_system()
    c = tutor_chat_generation()
    d = tutor_chat_generation()
    assert a == b
    assert c == d
    from app.features.hatch_learning.read_block_tutor import GENERATION_SYSTEM, TUTOR_SYSTEM

    assert a == TUTOR_SYSTEM
    assert c == GENERATION_SYSTEM
    assert "{{" not in a
    assert "{{" not in c
