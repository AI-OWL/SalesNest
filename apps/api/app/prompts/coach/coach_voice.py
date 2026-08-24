"""Shared Hatch Coach persona — thin loader over ``hatch/tutor/*.j2``.

Tune identity, moves, and voice in ``apps/api/app/prompts/hatch/tutor/``.
This module keeps existing import paths working.
"""

from app.prompts.hatch.tutor.render import (
    chat_style,
    example_why,
    full_contract,
    practice_outcomes,
    quiz_feedback,
    senior_trainer_persona,
    teacher_moves,
    voice_rules,
)

# Identity + how this coach shows up with a learner.
COACH_PERSONA = senior_trainer_persona()

# Style bans shared by every surface (spoken + written).
COACH_VOICE_RULES = voice_rules()

# How the coach teaches in every mode (explain / wrong / correct / Q&A).
COACH_TEACHER_MOVES = teacher_moves()

# Thin style block for in-lesson tutor chat (scope/grounding stays in the caller).
COACH_TUTOR_CHAT_STYLE = chat_style()

# Practice open / wrong / correct spoken lines.
COACH_PRACTICE_OUTCOME = practice_outcomes()

# Written MCQ feedback (on-screen why-right / why-wrong).
COACH_VOICE_QUIZ_FEEDBACK = quiz_feedback()

# Say this / Not this why notes (caption / goodWhy / badWhy).
COACH_EXAMPLE_WHY = example_why()

# Combined block for surfaces that want persona + style + moves in one inject.
COACH_FULL_CONTRACT = full_contract()
