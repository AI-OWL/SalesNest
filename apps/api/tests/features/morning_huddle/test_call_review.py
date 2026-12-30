from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

from app.features.analytics_v2.overview_kpis import Call
from app.features.auth import store_access
from app.features.call_review import service as svc

NOW = datetime(2026, 12, 30, 12, tzinfo=timezone.utc)
REP = uuid4()


def _call(score=85, outcome="advanced", client="Sarah", hours=2, objections=()):
    coaching = {
        "overall_score": score,
        "call_outcome": outcome,
        "objection_handling": {
            "objections": [{"objection": o, "overcome": won} for o, won in objections]
        },
    }
    return Call(uuid4(), "Alex Kim", client, NOW - timedelta(hours=hours), coaching, False, REP)


def test_deal_status():
    assert svc.deal_status(_call(), NOW) == "on_track"
    assert svc.deal_status(_call(score=40), NOW) == "at_risk"
    assert svc.deal_status(_call(outcome="stalled"), NOW) == "going_cold"
    assert svc.deal_status(_call(hours=24 * 6), NOW) == "going_cold"
    assert svc.deal_status(_call(outcome="won"), NOW) is None


def test_group_deals_uses_latest_call_and_sorts_by_risk():
    old, new = _call(score=40, hours=30), _call(client="sarah")
    risky = _call(score=40, client="Ben", hours=20)
    closed = [_call(client="Cy", hours=9), _call(client="Cy", outcome="lost")]
    deals = svc.group_deals([new, risky, old, *closed], NOW)
    assert [(s, cs) for _, s, cs in deals] == [("at_risk", [risky]), ("on_track", [old, new])]


def test_quotes_and_excerpts_come_from_the_transcript():
    call = _call(
        objections=[("CarMax offered me more for my Civic", False), ("Invented line here", False)]
    )
    lines = svc.transcript_lines(
        [
            {"speaker": "Sarah", "text": "Well, CarMax offered me more for my Civic."},
            {"speaker": "Alex Kim", "text": "Okay, I will text you the numbers."},
        ],
        call.analysis,
        call.rep_name,
    )
    quotes = svc.buyer_quotes(call, lines, "Zoom")
    assert [q.text for q in quotes] == ["Well, CarMax offered me more for my Civic."]
    out = svc.excerpts_of(
        call, lines, [{"passage": "I will text you the numbers", "issue": "No close"}]
    )
    assert [(e.speaker, e.note) for e in out] == [("customer", None), ("rep", "No close")]


def test_quotes_fall_back_to_the_line_before_the_reply():
    call = _call()
    call.analysis["objection_handling"]["objections"] = [
        {
            "objection": "Price too high",
            "overcome": False,
            "rep_response": "Let me check with my manager",
        }
    ]
    chunks = [
        {"speaker": "Sarah", "text": "That monthly number is way over my budget."},
        {"speaker": "Alex Kim", "text": "Let me check with my manager."},
    ]
    lines = svc.transcript_lines(chunks, call.analysis, call.rep_name)
    assert [q.text for q in svc.buyer_quotes(call, lines, "Zoom")] == [chunks[0]["text"]]
    unknown = svc.transcript_lines(chunks, call.analysis, "Someone Else")
    assert svc.buyer_quotes(call, unknown, "Zoom") == []
    out = svc.excerpts_of(call, unknown, [{"passage": chunks[1]["text"], "issue": "Weak"}])
    assert [e.speaker for e in out] == ["rep"]


def test_active_store_requires_a_grant(monkeypatch):
    home, other = uuid4(), uuid4()
    p = SimpleNamespace(id=uuid4(), role="admin", organization_id=home, active_unit_id=other)
    monkeypatch.setattr(store_access, "has_store_grant", lambda *_: False)
    assert store_access.active_org_id(p, object()) == home
    monkeypatch.setattr(store_access, "has_store_grant", lambda *_: True)
    assert store_access.active_org_id(p, object()) == other
    p.role = "salesrep"
    assert store_access.active_org_id(p, object()) == home
    assert store_access.active_org_id(None) is None
