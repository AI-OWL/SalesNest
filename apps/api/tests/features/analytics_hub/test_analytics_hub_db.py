"""Opt-in end-to-end check on a scratch Postgres database:

ANALYTICS_TEST_DATABASE_URL=postgresql://user@localhost:55432/scratch pytest ...
"""

import os
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

import pytest
from sqlalchemy import Column, MetaData, Table, create_engine, text
from sqlalchemy.orm import sessionmaker

from app.features.analytics_hub import crm, export, service
from app.features.analytics_hub.schemas import AnalyticsFilters
from app.features.auth.context import AuthContext
from app.features.crm.deal_enrichment import DealRecord
from app.features.morning_huddle import service as huddle
from app.models.call_capture import UnifiedSession
from app.models.company_dna import CompanyDna
from app.models.course_engine import CourseLessonProgress
from app.models.crm_connections import CRMConnection
from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.hatch_quiz_attempts import HatchQuizAttempt
from app.models.morning_huddle import RoleplayAssignment
from app.models.organizations import Organization
from app.models.personas import Persona
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.models.pulse import StorePulseItem
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.session_transcripts import SessionTranscript
from app.models.teams import Team, TeamMember
from app.models.training_sessions import TrainingSession
from app.models.workspace import AgentMemoryEntry, WorkspaceConnection, WorkspaceIngestEvent

_URL = os.environ.get("ANALYTICS_TEST_DATABASE_URL", "").strip()
pytestmark = pytest.mark.skipif(not _URL, reason="set ANALYTICS_TEST_DATABASE_URL to run")
_MIG = Path(__file__).resolve().parents[3] / "migrations"
_TABLES = (
    Organization, Profile, Persona, PlaygroundScenario, PlaygroundScenarioAssignment, CompanyDna,
    UnifiedSession, TrainingSession, SessionScore, SessionReportCard, SessionTranscript,
    CourseLessonProgress, CRMConnection, HatchCallAttempt, HatchCourse, HatchEnrollment,
    HatchModuleProgress, HatchModule, HatchQuizAttempt, StorePulseItem, Team, TeamMember,
    AgentMemoryEntry, WorkspaceConnection, WorkspaceIngestEvent,
)  # fmt: skip


@pytest.fixture
def db_session(monkeypatch):
    schema = f"t{uuid4().hex[:8]}"
    admin = create_engine(_URL)
    with admin.begin() as c:
        c.execute(text(f"CREATE SCHEMA {schema}"))
    engine = create_engine(_URL, connect_args={"options": f"-csearch_path={schema}"})
    meta = MetaData()
    for m in _TABLES:
        cols = [Column(c.name, c.type, primary_key=c.primary_key) for c in m.__table__.columns]
        Table(m.__tablename__, meta, *cols)
    meta.create_all(engine)
    with engine.begin() as c:
        c.execute(
            text("ALTER TABLE playground_scenario_assignments ADD UNIQUE (scenario_id, user_id)")
        )
        c.execute(text((_MIG / "morning_huddle.sql").read_text()))
        c.execute(text((_MIG / "analytics_hub_indexes.sql").read_text()))
    make = sessionmaker(engine, autoflush=False)

    @contextmanager
    def session():
        with make.begin() as db:
            yield db

    import app.core.database as database
    from app.features.playground.service import PlaygroundService

    for mod in (service, crm, huddle, database):
        monkeypatch.setattr(mod, "get_db_session", session)
    monkeypatch.setattr(huddle, "_sync_work_board", lambda *a: None)
    monkeypatch.setattr(service, "_avatars", lambda *a: {})
    monkeypatch.setattr(PlaygroundService, "_hub_id_from_company_dna", lambda *a: "automobile")
    service.invalidate()
    yield session
    engine.dispose()
    with admin.begin() as c:
        c.execute(text(f"DROP SCHEMA {schema} CASCADE"))
    admin.dispose()


def _ins(db, model, **kw):
    kw.setdefault("id", uuid4())
    db.execute(model.__table__.insert().values(**kw))
    return kw["id"]


def _practice(db, uid, at, score, **meta):
    sid = _ins(
        db,
        TrainingSession,
        user_id=uid,
        status="completed",
        started_at=at,
        completed_at=at,
        duration_seconds=120,
        updated_at=at,
        metadata=meta,
    )
    _ins(
        db,
        SessionScore,
        session_id=sid,
        overall_score=score,
        objection_handling_score=score,
        tonality_score=70,
        updated_at=at,
        feedback={
            "metrics": {"user_word_count": 40, "total_words": 100},
            "objections": {"details": [{"objection": "monthly payment", "overcome": True}]},
        },
    )
    _ins(
        db,
        SessionReportCard,
        session_id=sid,
        user_id=uid,
        overall_score=score,
        total_turns=4,
        filler_word_count=2,
        generated_at=at,
        metrics_json=[
            {"label": k, "score": score - i * 5}
            for i, k in enumerate(
                ("Needs Discovery", "Value Articulation", "Active Listening", "Closing")
            )
        ],
    )
    words = " ".join(["word"] * 30)
    _ins(
        db,
        SessionTranscript,
        session_id=sid,
        speaker="user",
        message=words,
        metadata={"started_at_ms": 1_700_000_000_000, "ended_at_ms": 1_700_000_012_000},
    )
    return sid


def _call(db, org, uid, at, score, outcome="advanced", client="Dana Fox", provider="zoom"):
    return _ins(
        db,
        UnifiedSession,
        organization_id=org,
        sales_rep_id=uid,
        client_name=client,
        provider=provider,
        channel="video",
        state="RELEASED_TO_ADMIN",
        started_at=at,
        created_at=at,
        updated_at=at,
        flagged_for_1on1=False,
        raw_transcript=[
            {
                "speaker": "rep",
                "text": "Um I think that is the best price we can do today",
                "start_ms": 40000,
                "end_ms": 46000,
            },
            {
                "speaker": "client",
                "text": "That monthly payment is too high for me",
                "start_ms": 47000,
                "end_ms": 52000,
            },
        ],
        ai_analysis={
            "meeting_summary": {"call_outcome": outcome, "key_topics": ["financing"]},
            "rep_coaching": {
                "overall_score": score,
                "dimension_scores": [
                    {"key": "discovery", "score": score},
                    {"key": "objection_handling", "score": score},
                ],
                "key_moments": [
                    {
                        "type": "miss",
                        "label": "Price",
                        "quote": "that is the best price we can do today",
                    }
                ],
                "objection_handling": {
                    "objections": [
                        {"objection": "monthly payment too high", "overcome": score > 70}
                    ]
                },
            },
        },
    )


def seed(db_session):
    now = datetime.now(timezone.utc).replace(second=5, microsecond=0)
    ago = lambda d, h=0: now - timedelta(days=d, hours=h)  # noqa: E731
    with db_session() as db:
        group = _ins(db, Organization, name="Group", kind="group", timezone="UTC")
        org = _ins(db, Organization, name="North", parent_id=group, timezone="UTC")
        other = _ins(db, Organization, name="South", parent_id=group, timezone="UTC")

        def person(o, role, name, **extra):
            return _ins(
                db,
                Profile,
                organization_id=o,
                role=role,
                full_name=name,
                created_at=ago(200),
                email=f"{name.split()[0].lower()}@x.test",
                onboarding_data=extra,
            )

        owner, boss = person(group, "owner", "Olive Owner"), person(org, "admin", "Max Boss")
        ann = person(org, "salesrep", "Ann Lee", job_title="Internet sales")
        ben, cy = person(org, "salesrep", "Ben Ortiz"), person(org, "salesrep", "Cy Park")
        dee = person(other, "salesrep", "Dee Moss")
        for i in range(24):
            _practice(db, ann, ago(i % 6, i), 78 + i % 10)
        for i in range(3):
            _practice(db, ben, ago(i + 1), 60 + i)
            _practice(db, cy, ago(i + 8), 70 + i)
        _practice(db, dee, ago(2), 66)
        _practice(db, ann, ago(40), 60)
        flagged = _call(db, org, ben, ago(5), 60, "lost")
        _call(db, org, ben, ago(5), 60, "lost", provider="gong")
        _call(db, org, ann, ago(3), 82, "won", "Eli Stone", "google_meet")
        _call(db, org, cy, ago(45), 55, "stalled", "Fay Wu")
        _call(db, org, cy, ago(4), 74, "advanced", "Gus Hill")
        _ins(db, CRMConnection, organization_id=org, provider="hubspot", status="connected")
        _ins(
            db,
            StorePulseItem,
            dealership_id=org,
            headline="Year end rebate",
            summary="Rebate live",
            category="inventory_promo",
            computed_at=ago(2),
        )
        course = _ins(
            db,
            HatchCourse,
            organization_id=org,
            title="Onboarding",
            status="published",
            library_audience="new_hire",
            published_at=ago(6),
        )
        m1 = _ins(
            db, HatchModule, course_id=course, title="Welcome", is_required=True, order_index=0
        )
        m2 = _ins(
            db, HatchModule, course_id=course, title="Objections", is_required=True, order_index=1
        )
        e1 = _ins(
            db,
            HatchEnrollment,
            user_id=cy,
            course_id=course,
            organization_id=org,
            status="graduated",
            enrolled_at=ago(20),
            started_at=ago(20),
            graduated_at=ago(10),
        )
        _ins(
            db,
            HatchModuleProgress,
            enrollment_id=e1,
            module_id=m1,
            status="completed",
            completed_at=ago(19),
            placed_out=True,
        )
        p = _ins(
            db,
            HatchModuleProgress,
            enrollment_id=e1,
            module_id=m2,
            status="completed",
            completed_at=ago(10),
        )
        for i, ok in enumerate((False, True)):
            _ins(
                db,
                HatchQuizAttempt,
                module_progress_id=p,
                quiz_type="assessment",
                passed=ok,
                created_at=ago(12 - i),
            )
        e2 = _ins(
            db,
            HatchEnrollment,
            user_id=ben,
            course_id=course,
            organization_id=org,
            status="in_progress",
            enrolled_at=ago(6),
        )
        _ins(
            db,
            HatchModuleProgress,
            enrollment_id=e2,
            module_id=m1,
            status="in_progress",
            started_at=ago(5),
        )

    def deal(i, who, outcome, stage="", amount=20000.0):
        day = ago(2 if outcome == "won" else i).date().isoformat()
        return DealRecord(
            str(i),
            f"Deal {i}",
            stage,
            outcome,
            amount,
            day,
            None,
            created_date=day,
            owner_email=f"{who}@x.test",
        )

    crm.save_deals(
        org,
        [
            deal(1, "ann", "won"),
            deal(2, "ann", "won"),
            deal(3, "ann", "open", "Appointment Scheduled"),
            deal(4, "ben", "lost"),
            deal(5, "ben", "open", "Test drive"),
            deal(6, "nobody", "won"),
        ],
    )
    ctx = lambda u, o, r: AuthContext(u, o, r, "", None)  # noqa: E731
    return dict(
        org=org,
        other=other,
        ann=ann,
        ben=ben,
        cy=cy,
        dee=dee,
        flagged=flagged,
        ago=ago,
        admin=ctx(boss, org, "admin"),
        owner=ctx(owner, group, "owner"),
        rep=ctx(ben, org, "salesrep"),
    )


def test_end_to_end(db_session):
    w = seed(db_session)
    f = AnalyticsFilters()
    admin = w["admin"]

    rev = service.revenue(admin, f)
    assert (rev.outcome_source, rev.crm_deals, rev.crm_deals_attributed) == ("crm", 6, 5)
    assert rev.kpis.pipeline_influenced.value == 60000
    assert rev.kpis.conversion_lift.value == 100
    assert rev.kpis.avg_ramp_days.value == 10
    assert rev.kpis.practice_to_live_gap.value is not None
    assert sum(p.units_closed for p in rev.timeline) == 3
    kinds = {e.type for p in rev.timeline for e in p.event_annotations}
    assert {"course_launch", "promotion", "crm_spike"} <= kinds
    assert [x.coached_cohort for x in rev.conversion_funnel] == [3, 3, 2, 2]

    calls = service.calls(admin, f)
    assert calls.meta.sample_size == 3 and calls.whisper_impact is None
    assert calls.top_objections[0].estimated_gross_risk == 20000
    (item,) = calls.flagged_feed.items
    assert item.can_generate_roleplay and item.quote_offset_seconds == 40

    with pytest.raises(LookupError):
        service.assign_roleplay(
            AuthContext(uuid4(), w["other"], "admin", "", None), item.call_evaluation_id
        )
    with pytest.raises(PermissionError):
        service.assign_roleplay(w["rep"], item.call_evaluation_id)
    done = service.assign_roleplay(w["owner"], item.call_evaluation_id)
    assert done.assigned_count == 1
    assert service.calls(admin, f).flagged_feed.total == 0
    with db_session() as db:
        db.query(RoleplayAssignment).update({"created_at": w["ago"](4)})
        _practice(db, w["ben"], w["ago"](3), 88, scenario_id=str(done.scenario_id))
        _call(db, w["org"], w["ben"], w["ago"](1), 77, "won", "Hal Ives")

    detail = service.rep(admin, f, w["ben"])
    (loop,) = detail.closed_loop_history
    assert (loop.call_score, loop.completion_score, loop.subsequent_call_score) == (60, 88, 77)
    assert any(p.store_top_20_benchmark for p in detail.improvement_curve)
    assert detail.delivery_metrics.speaking_pace_wpm == 150

    teams = service.teams(admin, f)
    assert teams.group_by == "role" and teams.benchmark.top_20_score
    assert teams.coaching_audit.auto_roleplays_completed == 1
    assert teams.coaching_audit.reviewed_calls == 1

    (course,) = service.courses(admin, f).courses
    assert (
        course.completion_pct,
        course.first_try_pass_pct,
        course.avg_retries,
        course.test_out_count,
    ) == (50, 0, 1, 1)
    assert course.lift_pts == 19

    owner_teams = service.teams(w["owner"], f)
    assert owner_teams.group_by == "rooftop" and len(owner_teams.rows) == 2
    with pytest.raises(PermissionError):
        service.teams(admin, AnalyticsFilters(rooftop_id=w["other"]))
    with pytest.raises(LookupError):
        service.rep(admin, f, w["dee"])

    assert [r.rep_id for r in service.reps(w["rep"], f).reps] == [w["ben"]]
    with pytest.raises(LookupError):
        service.rep(w["rep"], f, w["ann"])
    mine = service.revenue(w["rep"], f)
    assert mine.crm_deals == 2 and [c.rep_id for c in mine.cohort_scatter] == [w["ben"]]
    assert mine.kpis.pipeline_influenced.empty_reason == "no_influenced_deals"
    assert not any(e.type == "promotion" for p in mine.timeline for e in p.event_annotations)
    assert service.teams(w["rep"], f).benchmark.top_20_score is None

    assert service.calls(admin, AnalyticsFilters(source="practice")).meta.sample_size == 0
    for tab in ("revenue-activation", "teams", "reps", "real-calls", "courses"):
        assert len("".join(export.stream(export.rows_for(admin, f, tab))).splitlines()) > 1
