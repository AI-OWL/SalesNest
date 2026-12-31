import os
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from fastapi import FastAPI
from sqlalchemy import Column, MetaData, Table, create_engine, text
from sqlalchemy.orm import sessionmaker

from app.features.analytics_v2.overview_kpis import Course, Module, SkillSample
from app.features.auth.context import AuthContext
from app.features.rep_overview import routes, service
from app.features.rep_overview.service import Sample, active_course, clean_tip, pick_focus
from app.models.call_capture import UnifiedSession
from app.models.course_engine import CourseLessonProgress
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.session_report_cards import SessionReportCard
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession
from tests.features.deal_feed.asgi_client import AsgiClient

NOW = datetime(2026, 12, 30, 18, tzinfo=timezone.utc)  # a Wednesday


def ago(days):
    return NOW - timedelta(days=days)


def sample(days, **dims):
    return Sample(uuid4(), SkillSample(at=ago(days), dims=dims, overall=70))


def test_focus_is_stable_until_new_activity():
    old, mid, new = sample(20, product=10), sample(10, discovery=50), sample(2, appointment=60)
    focus = pick_focus(NOW, [old, mid, new])
    assert (focus.key, focus.score, focus.source_id) == ("discovery", 50, new.id)
    assert pick_focus(NOW + timedelta(days=9), [old, mid, new]).key == "discovery"
    assert pick_focus(NOW, [sample(31, discovery=40)]) is None
    assert pick_focus(NOW, [sample(1)]) is None


def test_week_starts_monday_in_org_timezone():
    tz = ZoneInfo("America/Chicago")
    assert service.week_start(NOW, tz) == datetime(2026, 12, 28, 6, tzinfo=timezone.utc)


def test_tip_limit_and_evidence():
    assert clean_tip(' "Ask two open questions first." ') == "Ask two open questions first."
    assert clean_tip(" ".join(["word"] * 13)) is None
    assert clean_tip("") is None
    ev = service.evidence_of(
        "trade_in",
        dims=[
            {"key": "objection_handling", "insight": "Caved early"},
            {"key": "closing", "insight": "x"},
        ],
        moments=[
            {"type": "win", "quote": "a"},
            {"type": "miss", "quote": "b", "coaching_note": "c"},
        ],
        objections=[
            {"objection": "My trade-in is worth more", "overcome": False},
            {"objection": "Too expensive", "overcome": False},
        ],
    )
    assert ev["skill_feedback"] == ["Caved early"]
    assert ev["transcript_misses"] == [{"rep_said": "b", "problem": "c"}]
    assert [o["buyer_said"] for o in ev["missed_objections"]] == ["My trade-in is worth more"]


def test_active_course_skips_finished_and_unassigned():
    mods = [Module("m")]
    a = Course(mods, ago(9), course_id=uuid4())
    b = Course(mods, ago(5), course_id=uuid4())
    done = Course(mods, ago(1), completed_at=ago(0), course_id=uuid4())
    assert active_course([a, b, done, Course(mods, None)], {a.course_id: ago(2)}) is a
    assert active_course([done], {}) is None


def _client(org, rep):
    app = FastAPI()
    app.include_router(routes.router, prefix="/api/overview")
    app.dependency_overrides[routes.member] = lambda: AuthContext(rep, org, "salesrep", "", None)
    return AsgiClient(app)


def test_validation():
    c = _client(uuid4(), uuid4())
    assert c.get("/api/overview/kpis?window=5d").status_code == 422
    assert c.put("/api/overview/weekly-goal", json={"weekly_goal": 0}).status_code == 422


# --- opt-in, on a scratch Postgres: ANALYTICS_TEST_DATABASE_URL=postgresql://... pytest ---

_URL = os.environ.get("ANALYTICS_TEST_DATABASE_URL", "").strip()
_SQL = Path(__file__).resolve().parents[3] / "migrations" / "rep_overview_kpis.sql"
_TABLES = (
    Organization,
    Profile,
    UnifiedSession,
    TrainingSession,
    SessionScore,
    SessionReportCard,
    CourseLessonProgress,
    HatchCourse,
    HatchEnrollment,
    HatchModuleProgress,
    HatchModule,
)


@pytest.fixture
def db_session(monkeypatch):
    if not _URL:
        pytest.skip("set ANALYTICS_TEST_DATABASE_URL to run")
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
    make = sessionmaker(engine, autoflush=False)

    @contextmanager
    def session():
        with make.begin() as db:
            yield db

    monkeypatch.setattr(service, "get_db_session", session)
    yield session
    engine.dispose()
    with admin.begin() as c:
        c.execute(text(f"DROP SCHEMA {schema} CASCADE"))
    admin.dispose()


def _ins(db, model, **kw):
    kw.setdefault("id", uuid4())
    db.execute(model.__table__.insert().values(**kw))
    return kw["id"]


def _practice(db, uid, at, score, closing=80, **meta):
    sid = _ins(
        db,
        TrainingSession,
        user_id=uid,
        status="completed",
        started_at=at,
        completed_at=at,
        metadata=meta,
    )
    _ins(db, SessionScore, session_id=sid, overall_score=score, improvements=["Ask sooner"])
    _ins(
        db,
        SessionReportCard,
        session_id=sid,
        user_id=uid,
        overall_score=score,
        metrics_json=[
            {"label": "Needs Discovery", "score": 80},
            {"label": "Closing", "score": closing, "insight": "No clear ask"},
        ],
    )
    return sid


def test_end_to_end(db_session, monkeypatch):
    with db_session() as db:
        org = _ins(db, Organization, name="North", timezone="UTC")
        rep = _ins(db, Profile, organization_id=org, role="salesrep")
        peer = _ins(db, Profile, organization_id=org, role="salesrep")
        _practice(db, peer, ago(1), 99)

    empty, job = service.build_kpis(org, rep, 7, NOW)  # works before the migration
    assert empty.practice_score is None and empty.sparkline_points == [] and job is None
    assert empty.weekly_goal is None and empty.active_course_name is None
    with pytest.raises(service.GoalsUnavailable):
        service.set_weekly_goal(org, rep, 3)

    with db_session() as db:
        db.execute(text(_SQL.read_text()))
        db.execute(text(_SQL.read_text()))  # idempotent
        db.execute(text("INSERT INTO rep_goals (org_id, weekly_goal) VALUES (:o, 4)"), {"o": org})
        _practice(db, rep, ago(9), 60)
        _practice(db, rep, ago(1), 70, closing=40)
        _practice(db, rep, ago(1), 10, evaluation_status="incomplete")
        course = _ins(db, HatchCourse, organization_id=org, title="Onboarding", status="published")
        m1, m2 = (
            _ins(db, HatchModule, course_id=course, title=t, is_required=True, order_index=i)
            for i, t in enumerate(("Welcome", "Objections"))
        )
        enr = _ins(
            db,
            HatchEnrollment,
            user_id=rep,
            course_id=course,
            organization_id=org,
            status="in_progress",
            enrolled_at=ago(5),
            updated_at=ago(5),
        )
        _ins(
            db,
            HatchModuleProgress,
            enrollment_id=enr,
            module_id=m1,
            status="completed",
            completed_at=ago(3),
            updated_at=ago(3),
        )
    with db_session() as db:
        assert db.execute(text("SELECT rep_id FROM rep_kpi_changes")).scalar() == rep
        db.execute(text("DELETE FROM rep_kpi_changes"))
        _ins(
            db,
            UnifiedSession,
            organization_id=org,
            sales_rep_id=rep,
            client_name="Dana Fox",
            state="RELEASED_TO_ADMIN",
            started_at=ago(0.5),
            created_at=ago(0.5),
            ai_analysis={
                "rep_coaching": {
                    "overall_score": 60,
                    "dimension_scores": [{"key": "closing", "score": 50}],
                },
                "admin_coaching": {"summary": "SECRET"},
            },
        )

    calls = []

    async def fake(system, user, **kw):
        calls.append(user)
        assert kw["schema_model"] is service.FocusTipShape
        return {"focus_tip": "Offer two specific appointment times before hanging up."}

    monkeypatch.setattr("app.features.hatch_ai.llm.openai_chat_json", fake)
    monkeypatch.setattr(service.settings, "OPENAI_API_KEY", "test")

    k, job = service.build_kpis(org, rep, 7, NOW)
    assert (k.practice_score, k.delta_vs_prior, k.practice_sessions) == (70, 10, 1)
    assert [p.score for p in k.sparkline_points] == [60, 70]
    assert (k.weekly_completed, k.weekly_goal) == (1, 4)
    assert (k.weakest_skill_key, k.weakest_skill_score) == ("appointment", 57)
    assert (k.training_completed, k.training_total, k.active_course_name) == (1, 2, "Onboarding")
    assert k.focus_tip_pending and job
    again, second = service.build_kpis(org, rep, 7, NOW)
    assert again.focus_tip_pending and second is None

    service.generate_tip(job)
    k, job = service.build_kpis(org, rep, 7, NOW)
    assert k.focus_tip.startswith("Offer two") and job is None and len(calls) == 1
    assert "No clear ask" in calls[0] and "SECRET" not in calls[0]

    # A failure ends the pending state and waits out the cooldown.
    with db_session() as db:
        _practice(db, rep, ago(0.1), 90)
    monkeypatch.setattr(service, "_ask", lambda *a: (_ for _ in ()).throw(TimeoutError()))
    _, job = service.build_kpis(org, rep, 7, NOW)
    service.generate_tip(job)
    k, job = service.build_kpis(org, rep, 7, NOW)
    assert k.practice_score == 80 and not k.focus_tip_pending and job is None

    c = _client(org, rep)
    for goal in (6, 8):
        assert c.put("/api/overview/weekly-goal", json={"weekly_goal": goal}).status_code == 200
    assert c.get("/api/overview/kpis?window=7d").json()["weekly_goal"] == 8
