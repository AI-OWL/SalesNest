from datetime import datetime, time, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy.exc import ProgrammingError

from app.features.analytics_v2.schemas import SkillScoreOut
from app.features.morning_huddle import routes, scenarios, scheduler, service
from app.features.morning_huddle.schemas import (
    AgingUnitOut,
    AssignDrillCreate,
    DrillOut,
    InventoryUnitIn,
)

NOW = datetime(2026, 12, 30, 17, 0, tzinfo=timezone.utc)  # 11:00 AM Chicago
CHI = service.zone("America/Chicago")


def _drill(key):
    return DrillOut(
        scenario_id=f"drill:{key}",
        title=key,
        duration_minutes=5,
        eligible_rep_count=3,
        already_assigned_today=False,
    )


def _unit():
    return AgingUnitOut(
        unit_id=uuid4(), label="2026 RAV4", days_on_lot=90, already_assigned_today=False
    )


def test_next_digest_rolls_to_tomorrow_after_the_slot():
    later = service.next_digest_at(NOW, time(8, 0), CHI)
    assert service.digest_label(later, NOW) == "Tomorrow, 8:00 AM"
    assert later.isoformat() == "2026-12-31T08:00:00-06:00"
    assert (
        service.digest_label(service.next_digest_at(NOW, time(13, 30), CHI), NOW)
        == "Today, 1:30 PM"
    )


def test_weakest_skill_leads_and_general_fills_in():
    skills = [
        SkillScoreOut(key="trade_in", label="T", score=40, samples=2),
        SkillScoreOut(key="payment", label="P", score=70, samples=2),
        SkillScoreOut(key="product", label="M", score=None, samples=0),
    ]
    picked = service.pick_drills(skills)
    assert [k for k, _ in picked[:2]] == ["trade_in", "payment"]
    assert len(picked) == 5 and picked[2][1] is None
    assert service.pick_drills(skills[2:])[0] == ("general", None)


def test_first_page_and_pagination():
    actions = service.order_actions([_drill("a"), _drill("b"), _drill("c")], [_unit(), _unit()])
    assert [a.kind for a in actions] == ["drill", "unit", "calls", "drill", "unit", "drill"]
    assert service.paginate(actions, 9, 4) == (actions[4:], 2)
    assert service.paginate([], 3, 4) == ([], 1)


def test_drill_uses_company_dna():
    dna = scenarios.Dna(
        pricing="We offer a $1,500 holiday rebate.", objections=["That payment is too high."]
    )
    spec = scenarios.drill_spec("payment", dna)
    assert spec.title == "Rebate & Payment Drill"
    assert spec.objections == ["That payment is too high."]
    assert "$1,500 holiday rebate" in spec.prompt
    assert scenarios.drill_title("payment", scenarios.Dna()) == "Payment Pushback Drill"


def test_spiff_stays_out_of_the_buyer_prompt():
    unit = SimpleNamespace(
        id=uuid4(),
        year=2026,
        make="Toyota",
        model="RAV4",
        trim=None,
        days_on_lot=95,
        spiff_bonus=500,
    )
    spec = scenarios.walkaround_spec(unit, scenarios.Dna())
    assert "2026 Toyota RAV4" in spec.prompt
    assert "$500" in spec.description and "$500" not in spec.prompt


def test_call_replay_targets_the_missed_objection():
    analysis = {
        "rep_coaching": {
            "improvements": ["Ask about budget earlier."],
            "objection_handling": {
                "objections": [{"objection": "My trade-in is worth more", "overcome": False}]
            },
        }
    }
    spec = scenarios.call_spec(
        uuid4(),
        analysis,
        {"filler_words": 10, "objection_handling": 30, "closing": 60},
        scenarios.Dna(),
    )
    assert "Trade In" in spec.title
    assert "Ask about budget earlier." in spec.description


def test_digest_is_due_once_per_day():
    prefs = SimpleNamespace(
        digest_enabled=True,
        timezone="America/Chicago",
        huddle_digest_time=time(10, 0),
        last_digest_on=None,
    )
    assert scheduler.is_due(prefs, NOW)
    prefs.last_digest_on = NOW.date()
    assert not scheduler.is_due(prefs, NOW)
    prefs.last_digest_on, prefs.huddle_digest_time = None, time(6, 0)
    assert not scheduler.is_due(prefs, NOW)


def test_routes_validate_and_map_errors(monkeypatch):
    auth = SimpleNamespace(org_id=uuid4(), user_id=uuid4(), role="admin")
    with pytest.raises(HTTPException) as e:
        routes.assign_drill(AssignDrillCreate(scenario_id="nope"), None, auth)
    assert e.value.status_code == 404
    with pytest.raises(ValidationError):
        AssignDrillCreate(scenario_id="drill:payment", rep_ids=[])
    with pytest.raises(ValidationError):
        InventoryUnitIn(vin="ABCDE", year=2026, make="Kia", model="K5", days_on_lot=-1)

    def missing(*_):
        raise ProgrammingError("select", {}, SimpleNamespace(pgcode="42P01"))

    monkeypatch.setattr(service, "get_huddle", missing)
    with pytest.raises(HTTPException) as e:
        routes.get_morning_huddle(None, 1, 3, None, auth)
    assert e.value.status_code == 503
