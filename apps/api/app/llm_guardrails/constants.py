"""Tunable floors. Change here — do not scatter magic numbers in generators."""

from __future__ import annotations

# Module checkpoint quizzes (the in-lesson MCQ screens).
MODULE_QUIZ_MIN_QUESTIONS = 4
MODULE_QUIZ_MAX_QUESTIONS = 5
QUIZ_OPTION_COUNT = 4
QUIZ_EXPLANATION_MIN_CHARS = 24

# End-of-module assessment can be a bit longer.
ASSESSMENT_QUIZ_MIN_QUESTIONS = 4
ASSESSMENT_QUIZ_MAX_QUESTIONS = 8

# ~130 spoken words/minute. 3-minute lecture = 300–600 words.
COURSE_SCRIPT_MIN_WORDS = 300
COURSE_SCRIPT_MAX_WORDS = 600

# Voice buyer prompt must name both of these (headings or close synonyms).
VOICE_OBJECTION_MARKERS = (
    "objection trigger",
    "objections you may raise",
    "objection_patterns",
    "## objections",
    "objections:",
    "pushback you will use",
)
VOICE_GOAL_MARKERS = (
    "scenario goal",
    "scenario goals",
    "sales rep's objectives",
    "the sales rep's objectives",
    "objectives:",
    "## objectives",
    "what the rep must achieve",
    "certification objectives",
)
