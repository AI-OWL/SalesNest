import asyncio
import random

import pytest

from app.features.hatch_learning import lesson_steps
from app.features.hatch_learning.lesson_steps import _shuffle_item, build_practice_variant

CORE = {
    "id": "l1-core_knowledge",
    "type": "core_knowledge",
    "summary": "Re-quotes go through the Acme pricing portal within 24 hours.",
    "sections": [{"heading": "Portal", "body": "Use the Acme pricing portal for every re-quote."}],
    "keyFacts": [{"fact": "Re-quotes are due within 24 hours."}],
}
GUIDED = {
    "id": "l1-guided_practice",
    "type": "guided_practice",
    "format": "best_response",
    "keyPointId": "kp1",
    "prompt": "What do you do?",
    "choices": [
        {
            "id": "l1-guided_practice-c1",
            "text": "Use the portal",
            "correct": True,
            "feedback": "Yes",
        },
        {"id": "l1-guided_practice-c2", "text": "Email a PDF", "correct": False, "feedback": "No"},
        {"id": "l1-guided_practice-c3", "text": "Wait a week", "correct": False, "feedback": "No"},
    ],
}
MCQ = {
    "id": "l1-check-q1",
    "kind": "mcq",
    "keyPointId": "kp1",
    "prompt": "Where do re-quotes go?",
    "options": ["Portal", "Email", "Phone", "Fax"],
    "correctIndex": 0,
    "explanation": "The portal.",
}
CONTENT = {
    "keyPoints": [{"id": "kp1", "text": "Re-quote through the portal"}],
    "steps": [CORE, GUIDED, {"id": "l1-check", "type": "check", "questions": [MCQ]}],
}


def test_shuffle_keeps_mcq_answer_in_sync():
    for seed in range(20):
        out = _shuffle_item(MCQ, random.Random(seed))
        assert out["options"][out["correctIndex"]] == "Portal"
        assert sorted(out["options"]) == sorted(MCQ["options"])
    assert MCQ["options"][0] == "Portal"


def test_fallback_reshuffles_with_unique_ids(monkeypatch):
    async def boom(*_a, **_k):
        raise RuntimeError("llm down")

    monkeypatch.setattr(lesson_steps, "openai_chat_json", boom)
    out = asyncio.run(
        build_practice_variant(content=CONTENT, step=GUIDED, question_id=None, attempt=2)
    )
    item = out["item"]
    assert out["fresh"] is False
    assert item["id"] == "l1-guided_practice-v2"
    assert all(c["id"].startswith("l1-guided_practice-v2-c") for c in item["choices"])
    assert sum(c["correct"] for c in item["choices"]) == 1


def test_invalid_llm_variant_falls_back(monkeypatch):
    async def bad(*_a, **_k):
        return {"kind": "mcq", "prompt": "x", "options": ["a"], "correctIndex": 3}

    monkeypatch.setattr(lesson_steps, "openai_chat_json", bad)
    step = CONTENT["steps"][2]
    out = asyncio.run(
        build_practice_variant(content=CONTENT, step=step, question_id="l1-check-q1", attempt=1)
    )
    assert out["fresh"] is False
    assert out["item"]["options"][out["item"]["correctIndex"]] == "Portal"


def test_valid_llm_variant_is_used(monkeypatch):
    async def good(*_a, **_k):
        return {
            "kind": "mcq",
            "prompt": "A buyer asks for a revised quote. Where does it go in Acme?",
            "options": ["Acme pricing portal", "Personal email", "Slack DM", "Printed copy"],
            "correctIndex": 0,
            "explanation": "Re-quotes go through the Acme pricing portal within 24 hours.",
        }

    monkeypatch.setattr(lesson_steps, "openai_chat_json", good)
    step = CONTENT["steps"][2]
    out = asyncio.run(
        build_practice_variant(content=CONTENT, step=step, question_id="l1-check-q1", attempt=1)
    )
    item = out["item"]
    assert out["fresh"] is True
    assert item["id"] == "l1-check-q1-v1" and item["keyPointId"] == "kp1"
    assert item["options"][item["correctIndex"]] == "Acme pricing portal"


def test_non_practice_step_rejected():
    with pytest.raises(ValueError):
        asyncio.run(build_practice_variant(content=CONTENT, step=CORE, question_id=None, attempt=1))
