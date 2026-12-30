from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import FastAPI
from pydantic import ValidationError

from app.features.analytics_hub import crm, data, export, routes
from app.features.analytics_hub import schemas as s
from app.features.analytics_hub import service
from app.features.analytics_v2.overview_kpis import Course, resolve_period
from app.features.auth.context import AuthContext, get_auth_context
from tests.features.deal_feed.asgi_client import AsgiClient

NOW = datetime(2026, 12, 30, 12, tzinfo=timezone.utc)
ORG, A, B = uuid4(), uuid4(), uuid4()


def _auth(role="admin", org=ORG):
    return AuthContext(uuid4(), org, role, "", None)


def _act(score=80, real=False, rep=A, hours=0, **kw):
    return data.Activity(uuid4(), rep, ORG, NOW - timedelta(hours=hours), score, real, **kw)


def _scope(viewer="manager", source="all"):
    members = [data.Member(u, ORG, n, "Sales rep", NOW) for u, n in ((A, "Ann Lee"), (B, "Bo Ray"))]
    period = resolve_period(date(2026, 12, 24), date(2026, 12, 30), "UTC")
    return data.Scope(
        viewer,
        A,
        viewer != "rep",
        [data.Rooftop(ORG, "North")],
        [ORG],
        members,
        members,
        period,
        "day",
        source,
        viewer == "rep",
    )


@pytest.mark.parametrize(
    "kw",
    [
        {"date_range": "14d"},
        {"source": "email"},
        {"rooftop_id": "nope"},
        {"date_range": "custom"},
        {"date_range": "7d", "start_date": "2026-01-01"},
        {"date_range": "custom", "start_date": "2026-02-01", "end_date": "2026-01-01"},
        {"date_range": "custom", "start_date": "2025-01-01", "end_date": "2026-06-01"},
    ],
)
def test_filters_reject_bad_input(kw):
    with pytest.raises(ValidationError):
        s.AnalyticsFilters(**kw)


def test_granularity_and_confidence():
    assert data.period_for(s.AnalyticsFilters(date_range="30d"), timezone.utc)[1] == "day"
    period, g = data.period_for(s.AnalyticsFilters(date_range="90d"), timezone.utc)
    assert (period.days, g) == (90, "week")
    assert s.Sampled(sample_size=4).model_dump()["low_confidence"] is True
    assert s.Sampled(sample_size=5).low_confidence is False


def test_dedupe_keeps_reviewed_copy_and_anonymous_calls():
    h = data.participant_hash("Dana Fox", {})
    assert h == data.participant_hash(" dana  FOX ", {})
    assert data.participant_hash("Customer", {}) == ""
    first, seen = _act(real=True, participants=h), _act(real=True, participants=h, reviewed=True)
    seen.started = NOW + timedelta(seconds=40)
    anon = [_act(real=True), _act(real=True)]
    other = _act(real=True, rep=B, participants=h)
    kept = {c.id for c in data.dedupe([first, seen, other, *anon])}
    assert kept == {seen.id, other.id, *(c.id for c in anon)}


def test_flag_and_skills():
    assert data.flag_reason(64, None, None) == "Low call score (64)"
    assert data.flag_reason(65, None, None) is None
    skills = data.skills_of(
        {"discovery": 70, "objection_handling": 50}, [("my trade-in is worth more", False)]
    )
    assert skills == {"discovery": 70, "trade_in": 50}
    assert data.objection_category("I need to ask my wife") == "Decision maker"


def test_access_rules(monkeypatch):
    kids = [SimpleNamespace(id=uuid4()), SimpleNamespace(id=uuid4())]
    monkeypatch.setattr(data, "list_child_dealerships", lambda db, g: kids)
    db = SimpleNamespace(
        get=lambda m, i: SimpleNamespace(id=i, name="N", team_comparison_enabled=True)
    )
    assert data.access(db, _auth("owner")) == ("owner", kids)
    assert data.access(db, _auth("admin"))[0] == "manager"
    assert data.access(db, _auth("salesrep"))[0] == "rep"
    assert data.access(db, _auth("something-new"))[0] == "rep"
    with pytest.raises(PermissionError):
        data.resolve(db, _auth("admin"), s.AnalyticsFilters(rooftop_id=uuid4()))
    asked = []
    monkeypatch.setattr(data, "load_roster", lambda db, ids, only=None: asked.append(only) or [])
    rep = _auth("salesrep")
    assert data.resolve(db, rep, s.AnalyticsFilters()).filtered
    assert asked == [rep.user_id]
    with pytest.raises(ValueError):
        data.resolve(db, rep, s.AnalyticsFilters(role="Ghost"))


def test_crm_mapping():
    idx = crm.owner_index([(A, "Ann@x.com", "Ann Lee"), (B, None, "Sam"), (uuid4(), None, "sam")])
    assert crm.match_owner(idx, "ann@x.com", None) == A
    assert crm.match_owner(idx, None, "ann lee") == A
    assert crm.match_owner(idx, None, "Sam") is None
    d = crm._deal(ORG, "1", {"stage": "appointmentscheduled", "amount": "nan"}, A)
    assert (d.outcome, d.reached, d.amount) == ("open", 1, None)
    assert crm._deal(ORG, "2", {"stage": "Closed Won"}, A).reached == 3
    assert crm._deal(ORG, "3", {"stage": "Test Drive"}, A).reached == 2


def _o(rep, result, amount=None):
    return service.Outcome(
        rep, NOW.date(), result, 3 if result == "won" else 0, result != "open", amount
    )


def test_revenue_math():
    outs = [_o(A, "won", 100), _o(A, "won", 50), _o(B, "won"), _o(B, "lost"), _o(A, "open", 25)]
    assert service.lift(outs, {A}) == (50.0, 4)
    assert service.lift(outs, set())[0] is None
    assert service.pipeline(outs, {A}, True) == (175.0, 4)
    assert service.pipeline([], {A}, True) == (None, 0)
    f = service.funnel(outs, {A}, {0, 3})
    assert (f[0].coached_cohort, f[0].low_practice_cohort, f[1].coached_cohort) == (3, 2, None)
    assert service.gap([_act(80), _act(70, True)]) == (10.0, 2)
    k = service.kpi(None, 3, 0, "points", "no_calls")
    assert (k.value, k.delta, k.empty_reason) == (None, None, "no_calls")


def test_objections_and_risk():
    calls = [
        _act(50, True, outcome="lost", objections=[("too expensive", False)]),
        _act(90, True, outcome="won", objections=[("price is high", True)]),
    ]
    (o,) = service.objections(calls, {ORG: 2000.0})
    assert (o.category, o.recovery_rate_pct, o.lost_deal_count, o.estimated_gross_risk) == (
        "Price",
        50.0,
        1,
        2000.0,
    )
    assert service.objections(calls, {})[0].estimated_gross_risk is None


def test_quote_timestamp_and_loop():
    c = _act(
        50,
        True,
        hours=50,
        captured=True,
        flag="Low",
        analysis={"key_moments": [{"type": "miss", "quote": "that is the best I can do"}]},
    )
    lines = service.timed_lines(
        [{"speaker": "rep", "text": "Well that is the best I can do.", "start_ms": 65000}],
        c.analysis,
        "Ann",
    )
    assert service.quote_of(c, lines, []) == ("Well that is the best I can do.", 65)
    w = data.Assignment(
        uuid4(),
        A,
        uuid4(),
        "Retry",
        NOW - timedelta(hours=40),
        NOW,
        True,
        c.id,
        NOW - timedelta(hours=20),
        85,
    )
    later = _act(72, True, hours=5, captured=True)
    (row,) = service.closed_loop([w], [c, later], NOW)
    assert (row.status, row.completion_score, row.subsequent_call_score) == ("completed", 85, 72)


def test_course_lift_needs_both_sides():
    course = Course([], NOW - timedelta(days=20), completed_at=NOW - timedelta(days=10))
    calls = {A: [_act(60, True, hours=24 * 25), _act(75, True, hours=24 * 5)]}
    assert service.course_lift([(A, course), (B, course)], calls) == (60.0, 75.0, 2)
    assert service._from_counter(3, True) == [False, False, True]


def test_delivery_ignores_missing():
    assert service.delivery([_act()]).sample_size == 0
    d = service.delivery([_act(talk_pct=40, fillers=6, duration=120)])
    assert (d.talk_to_listen_ratio, d.filler_words_per_min, d.speaking_pace_wpm) == (40, 3, None)


def test_cache_respects_watermark_and_invalidation(monkeypatch):
    @contextmanager
    def session():
        yield None

    mark, built = ["1"], []
    monkeypatch.setattr(service, "get_db_session", session)
    monkeypatch.setattr(service, "resolve", lambda db, a, f: _scope())
    monkeypatch.setattr(service, "watermark", lambda *a: mark[0])
    service.invalidate()
    get = lambda: service._cached(
        None, s.AnalyticsFilters(), "t", lambda *a: built.append(1) or len(built)
    )  # noqa: E731
    assert get() == get() == 1
    mark[0] = "2"
    assert get() == 2
    service.invalidate(ORG)
    assert get() == 3


def test_csv_escapes_formulas():
    out = "".join(export.stream([["=SUM(A1)", -3.5, None, "ok"]]))
    assert out.endswith("'=SUM(A1),-3.5,,ok\r\n")


def test_routes(monkeypatch):
    app = FastAPI()
    app.include_router(routes.router, prefix="/api/v1")
    who = [_auth()]
    app.dependency_overrides[get_auth_context] = lambda: who[0]
    client = AsgiClient(app)
    base = "/api/v1/analytics"
    assert client.get(f"{base}/teams?date_range=custom").status_code == 422
    assert client.get(f"{base}/teams?source=x").status_code == 422
    assert client.get(f"{base}/export?tab=x").status_code == 422

    def deny(*a):
        raise PermissionError("nope")

    monkeypatch.setattr(service, "teams", deny)
    assert client.get(f"{base}/teams").status_code == 403
    monkeypatch.setattr(
        service, "reps", lambda a, f: s.RepsOut(meta=service.meta(_scope(), 0), reps=[])
    )
    body = client.get(f"{base}/reps").json()
    assert body["meta"]["low_confidence"] is True
    res = client.get(f"{base}/export?tab=reps")
    assert res.headers["content-type"].startswith("text/csv") and "full_name" in res.text
    who[0] = _auth("salesrep")
    assert client.post(f"{base}/real-calls/{uuid4()}/roleplay").status_code == 403
    assert client.post(f"{base}/crm-sync").status_code == 403
