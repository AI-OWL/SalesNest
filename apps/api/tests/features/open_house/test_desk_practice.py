"""Practice Desk briefs become Training Hub scenarios, and results come back to the chat."""

import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace
from urllib.parse import unquote
from uuid import uuid4

import pytest

from app.features.open_house import desk_practice
from app.features.open_house.schemas import DeskPracticeBrief


def _brief(**extra) -> DeskPracticeBrief:
    data = {
        "chat_id": "chat-1",
        "turn_id": "turn-1",
        "title": "412 Oak St, 3 bed ranch",
        "domain": "Real estate",
        "overview": "Single level ranch with a new roof near Riverside Park.",
        "facts": [{"label": "Asking price", "value": "$489,000"}],
        "pros": ["Walk to Riverside Park", "Great for families with kids"],
        "cons": ["Original kitchen"],
        "objections": [
            {"question": "Is the price fair?", "answer": "Listed at $489,000."},
            {"question": "Does the kitchen need a remodel?", "answer": "A quote is on file."},
        ],
    }
    data.update(extra)
    return DeskPracticeBrief(**data)


def test_brief_becomes_a_grounded_training_scenario():
    confirmed = desk_practice.build_confirmed_scenario(_brief())
    assert confirmed.title == "412 Oak St, 3 bed ranch"
    assert confirmed.industry == "Real estate"
    assert confirmed.source == "practice_desk"
    assert confirmed.objection_patterns[:2] == [
        "Is the price fair?",
        "Does the kitchen need a remodel?",
    ]
    assert "$489,000" in confirmed.system_prompt
    assert "Walk to Riverside Park" in confirmed.system_prompt
    assert "families with kids" not in confirmed.system_prompt
    assert len(confirmed.practice_prompt) >= 10


def test_focus_objection_is_raised_first_and_named_in_the_title():
    confirmed = desk_practice.build_confirmed_scenario(
        _brief(focus="Does the kitchen need a remodel?")
    )
    assert confirmed.objection_patterns[0] == "Does the kitchen need a remodel?"
    assert confirmed.objection_patterns.count("Does the kitchen need a remodel?") == 1
    assert confirmed.title.endswith("Does the kitchen need a remodel?")
    assert "Drill this objection" in confirmed.practice_prompt


def test_same_chat_keeps_the_same_persona():
    first = desk_practice.build_confirmed_scenario(_brief())
    again = desk_practice.build_confirmed_scenario(_brief(focus="Is the price fair?"))
    assert first.persona_name == again.persona_name


def test_start_practice_tags_the_session_and_returns_to_the_chat():
    calls = {}

    async def start_session(**kwargs):
        calls["start"] = kwargs
        return SimpleNamespace(session_id="sess-9", persona_name="Jordan Ellis")

    def merge(session_id, patch):
        calls["merge"] = (session_id, patch)
        return True

    out = asyncio.run(
        desk_practice.start_desk_practice(
            uuid4(),
            uuid4(),
            _brief(focus="Is the price fair?"),
            start_session=start_session,
            merge_metadata=merge,
        )
    )
    assert calls["start"]["call_direction"] == "outbound"
    assert calls["merge"][0] == "sess-9"
    assert calls["merge"][1]["desk_chat_id"] == "chat-1"
    assert calls["merge"][1]["source"] == "practice_desk"
    assert out["training_path"].startswith("/training/sess-9?")
    assert "/open-house?chat=chat-1&scored=sess-9" in unquote(out["training_path"])


def test_start_practice_surfaces_training_errors():
    async def start_session(**_kwargs):
        raise ValueError("No workspace")

    with pytest.raises(desk_practice.DeskPracticeError) as caught:
        asyncio.run(
            desk_practice.start_desk_practice(
                uuid4(), None, _brief(), start_session=start_session, merge_metadata=lambda *_: True
            )
        )
    assert caught.value.status_code == 422


class _FakeScenarioService:
    def __init__(self):
        self.calls = []

    async def create_and_assign(self, org_id, user_id, confirmed, targets):
        self.calls.append(targets)
        people = [SimpleNamespace(full_name=f"Rep {i}", email=None) for i, _ in enumerate(targets)]
        return SimpleNamespace(id=uuid4(), title=confirmed.title, assignees=people)


def test_rep_saves_scenario_to_their_own_hub():
    svc = _FakeScenarioService()
    me = uuid4()
    out = asyncio.run(
        desk_practice.save_desk_scenario(
            user_id=me,
            org_id=uuid4(),
            is_manager=False,
            brief=_brief(),
            assignee_ids=[],
            service=svc,
        )
    )
    assert svc.calls == [[me]]
    assert out["assigned_count"] == 1
    assert out["hub_path"].startswith("/training?scenario=")


def test_only_managers_can_assign_reps():
    with pytest.raises(desk_practice.DeskPracticeError) as caught:
        asyncio.run(
            desk_practice.save_desk_scenario(
                user_id=uuid4(),
                org_id=uuid4(),
                is_manager=False,
                brief=_brief(),
                assignee_ids=[uuid4()],
                service=_FakeScenarioService(),
            )
        )
    assert caught.value.status_code == 403


def test_manager_assigns_selected_reps_in_one_call():
    svc = _FakeScenarioService()
    reps = [uuid4(), uuid4()]
    out = asyncio.run(
        desk_practice.save_desk_scenario(
            user_id=uuid4(),
            org_id=uuid4(),
            is_manager=True,
            brief=_brief(),
            assignee_ids=reps + reps[:1],
            service=svc,
        )
    )
    assert svc.calls == [reps]
    assert out["assigned_count"] == 2
    assert out["assignee_names"] == ["Rep 0", "Rep 1"]


def test_result_summary_prefers_the_report_card():
    session = SimpleNamespace(
        id=uuid4(),
        status="completed",
        duration_seconds=240,
        completed_at=datetime.now(timezone.utc),
    )
    score = SimpleNamespace(
        overall_score=71.6,
        strengths=["Asked about timing"],
        improvements=["Quote the source for the price"],
        feedback={"next_steps": ["Book the showing"]},
    )
    card = SimpleNamespace(
        overall_score=74,
        overall_grade="B",
        headline="Solid discovery",
        summary_paragraph="You listened well.",
        highlights_json=None,
        priority_coaching_points_json=None,
    )
    out = desk_practice.summarize_result(session, score, card, "chat-1")
    assert out["status"] == "ready"
    assert out["overall_score"] == 74
    assert out["grade"] == "B"
    assert out["next_steps"] == ["Book the showing"]
    assert "chat%3Dchat-1" in out["results_path"]


def test_result_summary_waits_for_scoring():
    session = SimpleNamespace(
        id=uuid4(), status="completed", duration_seconds=90, completed_at=None
    )
    out = desk_practice.summarize_result(session, None, None, "")
    assert out["status"] == "scoring"
    assert out["overall_score"] is None
    live = desk_practice.summarize_result(
        SimpleNamespace(id=uuid4(), status="in_progress", duration_seconds=None, completed_at=None),
        None,
        None,
        "",
    )
    assert live["status"] == "in_progress"
