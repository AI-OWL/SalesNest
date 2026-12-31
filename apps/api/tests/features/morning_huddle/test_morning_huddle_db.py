"""Opt-in end-to-end check on an empty scratch Postgres database:

MORNING_HUDDLE_TEST_DATABASE_URL=postgresql://user@localhost:55432/scratch pytest ...
"""

import os
from contextlib import contextmanager
from datetime import datetime, time, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import pytest
from sqlalchemy import Column, MetaData, Table, create_engine, text
from sqlalchemy.orm import sessionmaker

from app.features.morning_huddle import scheduler, service
from app.features.morning_huddle.schemas import InventoryUnitIn
from app.models.call_capture import UnifiedSession
from app.models.company_dna import CompanyDna
from app.models.morning_huddle import RoleplayAssignment
from app.models.organizations import Organization
from app.models.personas import Persona
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

_URL = os.environ.get("MORNING_HUDDLE_TEST_DATABASE_URL", "").strip()
pytestmark = pytest.mark.skipif(not _URL, reason="set MORNING_HUDDLE_TEST_DATABASE_URL to run")
_SQL = (Path(__file__).resolve().parents[3] / "migrations" / "morning_huddle.sql").read_text()
_PARENTS = (
    Organization, Profile, Persona, PlaygroundScenario, PlaygroundScenarioAssignment,
    CompanyDna, UnifiedSession, TrainingSession, SessionScore, SessionReportCard,
)  # fmt: skip


@pytest.fixture
def db_session(monkeypatch):
    schema = f"t{uuid4().hex[:8]}"
    admin = create_engine(_URL)
    with admin.begin() as c:
        c.execute(text(f"CREATE SCHEMA {schema}"))
    engine = create_engine(_URL, connect_args={"options": f"-csearch_path={schema}"})
    meta = MetaData()
    for m in _PARENTS:
        Table(
            m.__tablename__,
            meta,
            *[Column(c.name, c.type, primary_key=c.primary_key) for c in m.__table__.columns],
        )
    meta.create_all(engine)
    with engine.begin() as c:
        c.execute(
            text("ALTER TABLE playground_scenario_assignments ADD UNIQUE (scenario_id, user_id)")
        )
        c.execute(text(_SQL))
        c.execute(text(_SQL))  # idempotent
    make = sessionmaker(engine, autoflush=False)

    @contextmanager
    def session():
        with make.begin() as db:
            yield db

    import app.core.database as database

    monkeypatch.setattr(service, "get_db_session", session)
    monkeypatch.setattr(database, "get_db_session", session)
    monkeypatch.setattr(service, "_sync_work_board", lambda *a: None)
    from app.features.playground.service import PlaygroundService

    monkeypatch.setattr(PlaygroundService, "_hub_id_from_company_dna", lambda *a: "automobile")
    yield session
    engine.dispose()
    with admin.begin() as c:
        c.execute(text(f"DROP SCHEMA {schema} CASCADE"))
    admin.dispose()


def test_huddle_flow(db_session):
    now = datetime.now(timezone.utc)
    org, boss, reps, call = uuid4(), uuid4(), [uuid4(), uuid4()], uuid4()
    auth = SimpleNamespace(org_id=org, user_id=boss, role="admin")
    analysis = {
        "rep_coaching": {"overall_score": 45, "dimension_scores": [{"key": "closing", "score": 30}]}
    }
    with db_session() as db:
        db.execute(Organization.__table__.insert().values(id=org))
        for uid, role in [(boss, "admin"), *[(r, "salesrep") for r in reps]]:
            db.execute(
                Profile.__table__.insert().values(
                    id=uid, organization_id=org, role=role, full_name="Sam", created_at=now
                )
            )
        db.execute(
            UnifiedSession.__table__.insert().values(
                id=call,
                organization_id=org,
                sales_rep_id=reps[0],
                state="RELEASED_TO_ADMIN",
                ai_analysis=analysis,
                created_at=now - timedelta(hours=1),
            )
        )

    unit = dict(
        vin="abc123", year=2026, make="Toyota", model="RAV4", days_on_lot=90, spiff_bonus=500
    )
    assert service.import_inventory(auth, [InventoryUnitIn(**unit)]) == 1
    service.import_inventory(auth, [InventoryUnitIn(**{**unit, "days_on_lot": 95})])

    h = service.get_huddle(auth, None, 1, 3)
    assert h.recommended_drill.scenario_id == "drill:appointment"
    assert h.recommended_drill.lowest_skill_score == 30
    assert h.aging_unit_spotlight.days_on_lot == 95
    assert h.flagged_calls.count == 1
    assert h.next_digest.timezone == "America/Chicago"
    assert [a.kind for a in h.actions] == ["drill", "unit", "calls"]

    first = service.assign_drill(auth, None, "drill:appointment", [reps[0]])
    assert first.message == "Assigned to 1 rep"
    h = service.get_huddle(auth, None, 1, 3)
    assert {r.user_id for r in h.reps} == set(reps)
    assert h.recommended_drill.assigned_rep_ids == [reps[0]] and h.recommended_drill.goal
    rest = service.assign_drill(auth, None, "drill:appointment", None)
    assert (rest.assigned_count, rest.scenario_id) == (1, first.scenario_id)
    assert service.assign_drill(auth, None, "drill:appointment", None).assigned_count == 0
    with pytest.raises(PermissionError):
        service.assign_drill(auth, None, "drill:appointment", [uuid4()])

    unit_id = h.aging_unit_spotlight.unit_id
    with pytest.raises(PermissionError):
        service.spotlight_unit(auth, None, unit_id, [uuid4()])
    assert service.spotlight_unit(auth, None, unit_id, [reps[0]]).assigned_count == 1
    spot = service.spotlight_unit(auth, None, unit_id)
    assert spot.assigned_count == 1
    h = service.get_huddle(auth, None, 1, 3)
    assert (
        h.recommended_drill.already_assigned_today and h.aging_unit_spotlight.already_assigned_today
    )
    assert h.aging_unit_spotlight.walkaround_scenario_id == spot.scenario_id

    assert service.list_flagged_calls(auth, None, 1, 10).items[0].can_assign
    assert service.assign_call_roleplay(auth, call).assigned_count == 1
    assert service.get_huddle(auth, None, 1, 3).flagged_calls.count == 0

    with db_session() as db:
        db.execute(
            TrainingSession.__table__.insert().values(
                id=uuid4(),
                user_id=reps[0],
                status="completed",
                started_at=now + timedelta(minutes=5),
                **{"metadata": {"scenario_id": str(first.scenario_id)}},
            )
        )
        db.execute(
            text(
                "UPDATE rooftop_settings SET timezone='UTC', huddle_digest_time='08:00', last_digest_on=NULL"
            )
        )
        assert db.query(PlaygroundScenarioAssignment).count() == 5
    slot = datetime.combine(now.date(), time(8, 5), timezone.utc)
    scheduler.run_once(slot)
    scheduler.run_once(slot)
    with db_session() as db:
        assert db.query(RoleplayAssignment).filter_by(status="completed").count() == 1
        inbox = db.get(Profile, boss).onboarding_data
        assert str(inbox).count("morning_huddle_digest") == 1


def test_inventory_reimport(db_session):
    from app.models.morning_huddle import InventoryUnit

    now = datetime.now(timezone.utc)
    org, boss, rep = uuid4(), uuid4(), uuid4()
    auth = SimpleNamespace(org_id=org, user_id=boss, role="admin")
    with db_session() as db:
        db.execute(Organization.__table__.insert().values(id=org))
        for uid, role in [(boss, "admin"), (rep, "salesrep")]:
            db.execute(
                Profile.__table__.insert().values(
                    id=uid, organization_id=org, role=role, full_name="Sam", created_at=now
                )
            )

    base = dict(year=2026, make="Toyota", model="RAV4")
    full = [
        InventoryUnitIn(vin=f"vin{i:04}", days_on_lot=i, trim="XLE", spiff_bonus=250.5, **base)
        for i in range(2000)
    ]
    assert service.import_inventory(auth, full) == 2000
    top = service.get_huddle(auth, None, 1, 3).aging_unit_spotlight
    assert (top.label, top.days_on_lot, top.spiff_bonus) == ("2026 Toyota RAV4 XLE", 1999, 250.5)
    spot = service.spotlight_unit(auth, None, top.unit_id)

    # A file without the optional columns keeps them; duplicates collapse to the last row.
    again = [InventoryUnitIn(vin="VIN1999", days_on_lot=d, **base) for d in (2000, 2100)]
    assert service.import_inventory(auth, again) == 1
    top = service.get_huddle(auth, None, 1, 3).aging_unit_spotlight
    assert (top.label, top.days_on_lot, top.spiff_bonus) == ("2026 Toyota RAV4 XLE", 2100, 250.5)

    service.import_inventory(
        auth, [InventoryUnitIn(vin="VIN1999", days_on_lot=2100, trim="Limited", **base)]
    )
    service.spotlight_unit(auth, None, top.unit_id)
    with db_session() as db:
        scenario = db.get(PlaygroundScenario, spot.scenario_id)
        assert scenario.title == "2026 Toyota RAV4 Limited Walkaround"
        assert "2100 days" in scenario.brief["situation_brief"]
        assert "RAV4 Limited." in db.get(Persona, scenario.persona_id).system_prompt

    service.import_inventory(
        auth, [InventoryUnitIn(vin="VIN1999", days_on_lot=2100, status="sold", **base)]
    )
    assert service.get_huddle(auth, None, 1, 3).aging_unit_spotlight.days_on_lot == 1998
    with db_session() as db:
        assert db.query(InventoryUnit).count() == 2000
