"""Pre-delivery guardrails: shape + fast checks. No network."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.llm_guardrails.constants import (
    MODULE_QUIZ_MAX_QUESTIONS,
    MODULE_QUIZ_MIN_QUESTIONS,
    QUIZ_OPTION_COUNT,
)
from app.llm_guardrails.failures import GuardrailFailure
from app.llm_guardrails.fast_checks import (
    check_course_script_word_count,
    check_module_quiz,
    check_quiz_question,
    check_voice_prompt,
    word_count,
)
from app.llm_guardrails.gate import deliver_course_script, ensure_voice_prompt
from app.llm_guardrails.openai_strict import openai_response_format, to_openai_strict_schema
from app.llm_guardrails.quiz_payload import deliver_module_quiz, extract_questions
from app.llm_guardrails.shapes import ModuleQuizShape, QuizQuestionShape


def _valid_question(i: int = 0) -> dict:
    return {
        "question": f"Buyer pushback {i}: what do you do first?",
        "options": [
            "Ask what is driving the concern",
            "Repeat your feature list",
            "Offer a discount immediately",
            "End the call",
        ],
        "correct_answer": 0,
        "explanation": "Asking what is driving the concern uncovers the real blocker before you pitch.",
    }


def test_strict_schema_forbids_extra_properties():
    schema = to_openai_strict_schema(ModuleQuizShape)
    fmt = openai_response_format(ModuleQuizShape, name="module_quiz")
    assert fmt["type"] == "json_schema"
    assert fmt["json_schema"]["strict"] is True
    assert schema.get("additionalProperties") is False
    assert "questions" in schema.get("required", [])


def test_quiz_question_rejects_three_options():
    q = _valid_question()
    q["options"] = q["options"][:3]
    fails = check_quiz_question(q, index=0)
    assert any("exactly 4" in f.message for f in fails)


def test_quiz_question_rejects_empty_explanation():
    q = _valid_question()
    q["explanation"] = ""
    fails = check_quiz_question(q, index=0)
    assert any(f.field.endswith("explanation") for f in fails)


def test_quiz_question_rejects_bad_correct_index():
    q = _valid_question()
    q["correct_answer"] = 9
    fails = check_quiz_question(q, index=0)
    assert any("correct_answer" in f.field for f in fails)


def test_module_quiz_requires_four_to_five():
    too_few = check_module_quiz([_valid_question(0), _valid_question(1)])
    assert too_few
    ok = check_module_quiz([_valid_question(i) for i in range(4)])
    assert ok == []
    too_many = check_module_quiz([_valid_question(i) for i in range(6)])
    assert too_many


def test_deliver_pads_short_quiz_to_four():
    payload = deliver_module_quiz(_valid_question(0), topic="discovery")
    questions = payload["questions"]
    assert MODULE_QUIZ_MIN_QUESTIONS <= len(questions) <= MODULE_QUIZ_MAX_QUESTIONS
    for q in questions:
        assert len(q["options"]) == QUIZ_OPTION_COUNT
        assert q["explanation"]
        assert q["correctIndex"] == q["correct_answer"]


def test_deliver_legacy_single_question_shape():
    raw = {
        "question": "A buyer says they already have a tool. Best move?",
        "options": [
            "Ask what is working and what is missing",
            "Say your tool is better",
            "Send a comparison PDF",
            "Ask for the close",
        ],
        "correctIndex": 0,
        "feedbackRight": "Asking what is working and missing uncovers the gap you can fill.",
    }
    payload = deliver_module_quiz(raw, topic="tools")
    assert len(payload["questions"]) >= 4
    assert payload["question"]


def test_extract_questions_from_both_dialects():
    assert len(extract_questions({"question": "Q", "options": ["a"]})) == 1
    assert len(extract_questions({"questions": [{"question": "Q1"}, {"question": "Q2"}]})) == 2


def test_pydantic_shape_rejects_missing_fields():
    with pytest.raises(ValidationError):
        QuizQuestionShape.model_validate({"question": "only this"})


def test_course_script_word_count_gate():
    short = ["Hello there."]
    assert check_course_script_word_count(short)
    with pytest.raises(GuardrailFailure):
        deliver_course_script(short, hard=True)
    words = ["word "] * 400
    assert deliver_course_script(words, hard=True) == 400


def test_voice_prompt_requires_objections_and_goals():
    empty = check_voice_prompt("You are Jordan, a busy VP. Stay in character.")
    assert any(f.field == "objection_triggers" for f in empty)
    assert any(f.field == "scenario_goals" for f in empty)

    repaired = ensure_voice_prompt(
        "You are Jordan, a busy VP.",
        objection_triggers=["Price feels high"],
        scenario_goals=["Book a follow-up"],
    )
    assert "OBJECTION TRIGGERS" in repaired
    assert "SCENARIO GOALS" in repaired
    assert "Price feels high" in repaired
    assert "Book a follow-up" in repaired
    assert (
        check_voice_prompt(
            repaired,
            objection_triggers=["Price feels high"],
            scenario_goals=["Book a follow-up"],
        )
        == []
    )


def test_hatch_persona_headings_already_pass():
    prompt = """You are Alex, a VP.

OBJECTIONS YOU MAY RAISE:
- Need to see a competitor first

THE SALES REP'S OBJECTIVES (they're trying to achieve these — you are NOT trying to achieve them):
- Uncover the blocker
"""
    assert check_voice_prompt(prompt) == []


def test_word_count_ignores_punctuation():
    assert word_count("Hello, world!") == 2
