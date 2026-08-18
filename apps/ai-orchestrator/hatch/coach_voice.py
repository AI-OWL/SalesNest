"""Hatch Coach voice — re-export from the canonical tutor prompt folder.

Tune prompts in ``apps/api/app/prompts/hatch/tutor/``. Do not duplicate persona text here.
"""

from app.prompts.coach.coach_voice import (
    COACH_EXAMPLE_WHY,
    COACH_FULL_CONTRACT,
    COACH_PERSONA,
    COACH_TEACHER_MOVES,
    COACH_VOICE_QUIZ_FEEDBACK,
    COACH_VOICE_RULES,
)

# Alias kept for existing orchestrator imports.
COACH_QUIZ_FEEDBACK = COACH_VOICE_QUIZ_FEEDBACK

COACH_PERSONA_BRIEF = (
    "Hatch Coach: senior sales trainer beside one rep. "
    "Knows their moves, psychology, and weak patterns. "
    "Explain clearly. Guide when wrong. Appreciate when correct. Always teach the why."
)
