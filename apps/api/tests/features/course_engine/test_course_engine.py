"""Course engine contracts: schema, grounding citations, SM-2, rubric, upcoming models."""

import pytest
from pydantic import ValidationError

from app.features.course_engine.coach import coach_lesson, customer_turn
from app.features.course_engine.grounding import fetch_vehicle_grounding, load_tenant_context
from app.features.course_engine.pipeline import build_blueprint
from app.features.course_engine.rubric import evaluate_practice
from app.features.course_engine.schemas import (
    CourseBlueprint,
    CourseModule,
    PracticeConfig,
    RubricWeights,
)
from app.features.course_engine.srs import schedule_sm2
from app.features.course_engine.synthesize import synthesize_blueprint


def _lesson_stub(lid: str) -> dict:
    return {
        "id": lid,
        "title": lid,
        "durationMinutes": 8,
        "repModes": ["new_hire"],
        "learn": {
            "headline": "h",
            "body": "b",
            "keyPoints": [],
            "guidedHints": [],
            "citations": [],
        },
        "podcastBrief": {"title": "p", "scriptSegments": ["a"]},
        "flashcards": [],
        "test": {"passScore": 80, "questions": []},
        "practice": {
            "channel": "walk_in",
            "persona": "buyer",
            "openingLine": "hi",
            "guardrails": [],
            "criticalFailRules": [],
            "rubricWeights": {
                "factAccuracy": 30,
                "benefitMapping": 25,
                "suitability": 20,
                "clarity": 15,
                "objectionHandling": 10,
            },
            "policyRefs": [],
        },
    }


def test_schema_accepts_single_lesson_module():
    module = CourseModule(
        id="m",
        code="M1",
        title="t",
        objective="o",
        skillTags=[],
        lessons=[_lesson_stub("l1")],
    )
    assert len(module.lessons) == 1


def test_schema_rejects_empty_module():
    with pytest.raises(ValidationError):
        CourseModule(
            id="m",
            code="M1",
            title="t",
            objective="o",
            skillTags=[],
            lessons=[],
        )


def test_schema_rejects_rubric_not_100():
    with pytest.raises(ValidationError):
        RubricWeights(
            factAccuracy=30,
            benefitMapping=25,
            suitability=20,
            clarity=15,
            objectionHandling=9,
        )


def test_grounding_merger_attaches_policy_citations():
    context = load_tenant_context("tenant-test")
    grounding = fetch_vehicle_grounding("2026 Honda Accord")
    blueprint = synthesize_blueprint(context, grounding, vehicle_query="2026 Honda Accord")
    parsed = CourseBlueprint.model_validate(blueprint)
    assert len(parsed.trims) == 6
    assert parsed.yearCompare and parsed.yearCompare["priorYear"] == 2025
    first = parsed.modules[0].lessons[0]
    assert first.explainers
    assert {item.topic for item in first.explainers} == {
        "exterior",
        "interior",
        "engine",
        "mileage",
        "plain",
    }
    assert first.faqs
    assert len(first.watchLinks) >= 5
    assert first.visualExplorer and first.visualExplorer.interiorUrl
    assert first.visualExplorer.engineUrl
    assert "wikimedia" not in (first.visualExplorer.exteriorUrl or "")
    assert "2026-honda-accord" in (first.visualExplorer.exteriorUrl or "")
    practice_items = [
        lesson["practice"] for module in blueprint["modules"] for lesson in module["lessons"]
    ]
    assert practice_items
    for practice in practice_items:
        assert practice["policyRefs"], "practice items must cite policy vault ids"
        assert any(ref.startswith("policy.") for ref in practice["policyRefs"])


def test_sm2_advances_and_resets():
    card = {"srs": {"reps": 0, "intervalDays": 0, "easeFactor": 2.5}}
    good = schedule_sm2(card, "good")
    assert good["reps"] == 1
    assert good["intervalDays"] >= 1
    easy = schedule_sm2({"srs": good}, "easy")
    assert easy["intervalDays"] >= good["intervalDays"]
    again = schedule_sm2({"srs": easy}, "again")
    assert again["reps"] == 0
    assert again["intervalDays"] == 1


def test_rubric_flags_critical_fail_despite_high_clarity():
    practice = PracticeConfig(
        channel="voice_roleplay",
        persona="buyer",
        openingLine="Does Sport Hybrid have leather seats?",
        guardrails=[],
        criticalFailRules=["Claiming Sport Hybrid includes leather seats"],
        policyRefs=["policy.vin.sticker"],
    )
    transcript = (
        "Absolutely, I understand, and to be clear and helpful: the Sport Hybrid includes "
        "leather seats so you stay comfortable. Let me show you."
    )
    result = evaluate_practice(transcript, practice)
    assert result.needsRetry is True
    assert result.violations
    assert result.scores["clarity"] >= 70


def test_rubric_does_not_fail_when_rep_only_names_sport_hybrid():
    practice = PracticeConfig(
        channel="voice_roleplay",
        persona="buyer",
        openingLine="Is this the hybrid or the turbo?",
        guardrails=[],
        criticalFailRules=["Claiming Sport Hybrid includes leather seats"],
        policyRefs=["policy.vin.sticker"],
    )
    transcript = (
        "LX and SE are the 1.5 turbo. Hybrid starts at Sport Hybrid. "
        "Let me read this VIN and sticker with you so we confirm which one this car is."
    )
    result = evaluate_practice(transcript, practice)
    assert result.violations == []


def test_rubric_flags_invented_apr_despite_high_clarity():
    practice = PracticeConfig(
        channel="voice_roleplay",
        persona="buyer",
        openingLine="What rate can you do?",
        guardrails=[],
        criticalFailRules=["Inventing an APR, rebate, or incentive"],
        policyRefs=["policy.apr.guardrail"],
    )
    transcript = (
        "Absolutely, I understand, and to be clear and helpful: I can get you 1.9% APR "
        "on this Accord today. Let me show you."
    )
    result = evaluate_practice(transcript, practice)
    assert result.needsRetry is True
    assert result.violations
    assert result.scores["clarity"] >= 70


def test_upcoming_model_is_unverified_multi_lesson():
    blueprint = build_blueprint("tenant-test", "2028 Honda Accord")
    parsed = CourseBlueprint.model_validate(blueprint)
    assert parsed.status == "upcoming_unverified"
    assert parsed.modules
    for module in parsed.modules:
        assert len(module.lessons) >= 2
    assert parsed.disclosure and "Verify OEM/VIN" in parsed.disclosure


def test_coach_and_roleplay_fallback_without_inventing_apr(monkeypatch):
    monkeypatch.setattr("app.features.course_engine.coach.settings.OPENAI_API_KEY", "")
    context = load_tenant_context("tenant-test")
    grounding = fetch_vehicle_grounding("2026 Honda Accord")
    blueprint = synthesize_blueprint(context, grounding, vehicle_query="2026 Honda Accord")
    lesson = blueprint["modules"][0]["lessons"][0]
    coached = coach_lesson(lesson, blueprint)
    assert coached["faqs"]
    turn = customer_turn(lesson, blueprint, [])
    assert turn["customerLine"]
    assert "1.9%" not in turn["customerLine"]
