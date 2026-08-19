"""Load Hatch tutor mascot prompts from ``hatch/tutor/*.j2``.

Feature code should import from here (or from ``app.prompts.coach.coach_voice``)
instead of inlining a second persona.
"""

from __future__ import annotations

from app.prompts.loader import load_text, render_prompt

_TUTOR = "hatch/tutor"


def senior_trainer_persona() -> str:
    return load_text(f"{_TUTOR}/senior_trainer_persona.j2")


def teacher_moves() -> str:
    return load_text(f"{_TUTOR}/teacher_moves.j2")


def voice_rules() -> str:
    return load_text(f"{_TUTOR}/voice_rules.j2")


def chat_style() -> str:
    return load_text(f"{_TUTOR}/chat_style.j2")


def practice_outcomes() -> str:
    return load_text(f"{_TUTOR}/practice_outcomes.j2")


def quiz_feedback() -> str:
    return load_text(f"{_TUTOR}/quiz_feedback.j2")


def practice_react_system() -> str:
    """Live checkpoint / activity reaction for this attempt."""
    return render_prompt(f"{_TUTOR}/practice_react.j2")


def quiz_explain_system() -> str:
    """Live MCQ why-correct / why-wrong (chosen option + this question)."""
    return render_prompt(f"{_TUTOR}/quiz_explain.j2")


def example_why() -> str:
    return load_text(f"{_TUTOR}/example_why.j2")


def tutor_chat_system() -> str:
    """Live in-lesson mascot Q&A (static screen pass)."""
    return render_prompt(f"{_TUTOR}/chat_system.j2")


def tutor_chat_generation() -> str:
    """Scoped follow-up generation when the screen under-covers an in-scope ask."""
    return render_prompt(f"{_TUTOR}/chat_generation.j2")


def full_contract() -> str:
    """Persona + voice + teacher moves in one inject (lesson writers, generation)."""
    return "\n\n".join(
        (
            senior_trainer_persona(),
            voice_rules(),
            teacher_moves(),
        )
    )
