"""Tunable floors. Change here — do not scatter magic numbers in generators."""

from __future__ import annotations

# Module checkpoint quizzes (the in-lesson MCQ screens) — 5 Q before voice cert.
MODULE_QUIZ_MIN_QUESTIONS = 5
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

# Post-generation LLM-as-a-Judge. Writer stays gpt-4o-mini; the evaluator is a
# higher-reasoning model (gpt-4o) scoring grounding, relevance, and safety.
FACT_CHECK_PASS_SCORE = 0.95
FACT_CHECK_MAX_RETRIES = 1
FACT_CHECK_MODEL = "gpt-4o"
FACT_CHECK_TIMEOUT_SECONDS = 40.0
# Skip the judge when there is not enough source text to check against.
FACT_CHECK_MIN_CONTEXT_CHARS = 80
# Regeneration after a fail: lower temperature + smaller DNA window.
FACT_CHECK_RETRY_TEMPERATURE = 0.0
FACT_CHECK_RETRY_CONTEXT_CHARS = 4000
