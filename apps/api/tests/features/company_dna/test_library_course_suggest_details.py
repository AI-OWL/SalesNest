from types import SimpleNamespace

import pytest

from app.features.company_dna import library_course_wizard as wiz
from app.features.company_dna.schemas import LibraryCourseSuggestDetailsRequest


@pytest.fixture
def wire():
    return SimpleNamespace(company_name="Acme")


@pytest.mark.asyncio
async def test_suggest_details_prompt_includes_title_and_course_material(monkeypatch, wire):
    seen = {}

    async def fake_llm(system, user, **_kw):
        seen["system"] = system
        seen["user"] = user
        return {
            "goal": "New hires act on Acme's code of conduct in daily work.",
            "expectations": "Name the four Acme values.\nKnow when to escalate a concern.",
            "selling_situations": [],
            "skill_focus": ["Ethical Judgment"],
            "topics": ["Code of conduct", "Conflicts of interest", "Code of conduct", ""],
        }

    monkeypatch.setattr(wiz, "openai_chat_json", fake_llm)
    body = LibraryCourseSuggestDetailsRequest(
        course_name="Ethics and Culture - New Hire",
        audience="new_hire",
        source_context="Acme values: integrity, ownership, candor, care.",
    )
    res = await wiz.suggest_course_details(wire, body)

    assert "Ethics and Culture - New Hire" in seen["system"]
    assert "integrity, ownership, candor, care" in seen["system"]
    assert "Ethics and Culture - New Hire" in seen["user"]
    assert "code of conduct" in res.goal
    assert res.expectations.count("\n") == 1
    assert res.skill_focus == ["Ethical Judgment"]
    assert res.topics == ["Code of conduct", "Conflicts of interest"]


@pytest.mark.asyncio
async def test_suggest_details_returns_empty_when_llm_fails(monkeypatch, wire):
    async def boom(*_a, **_kw):
        raise RuntimeError("down")

    monkeypatch.setattr(wiz, "openai_chat_json", boom)
    body = LibraryCourseSuggestDetailsRequest(course_name="Ethics and Culture")
    res = await wiz.suggest_course_details(wire, body)

    assert res.goal == ""
    assert res.expectations == ""


@pytest.mark.asyncio
async def test_suggest_details_respects_fill_flags(monkeypatch, wire):
    async def fake_llm(*_a, **_kw):
        return {"goal": "Learners apply the ethics policy.", "expectations": "Spot a conflict."}

    monkeypatch.setattr(wiz, "openai_chat_json", fake_llm)
    body = LibraryCourseSuggestDetailsRequest(
        course_name="Ethics and Culture", fill_goal=False, fill_expectations=True
    )
    res = await wiz.suggest_course_details(wire, body)

    assert res.goal == ""
    assert res.expectations
