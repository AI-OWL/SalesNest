import hashlib
import hmac
import time
from datetime import date, datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.features.admin_portal import schemas as ps
from app.features.integrations.adapters import adapter
from app.features.integrations.adapters.base import WebhookRejected
from app.features.revenue import coach, hiring, mcp_auth, mcp_server, review
from app.features.revenue import schemas as s
from app.features.revenue import scoring, whisper
from app.features.revenue.service import strip_invented, verbatim
from app.middleware.request_tracing import trace_context

BODY = "Rep: What budget have you set aside?\nBuyer: We need finance to approve anything."


def test_quotes_must_be_verbatim():
    assert verbatim('"need finance to approve"', BODY) == "need finance to approve"
    assert verbatim("we will sign today", BODY) == ""
    assert verbatim("We", BODY) == ""
    out = strip_invented('They said "we will sign tomorrow" and "need finance to approve".', BODY)
    assert '"we will sign tomorrow"' not in out and '"need finance to approve"' in out


def test_scoring_and_thresholds():
    prefs = ps.SettingsOut()
    prefs.automation_rules.drill_triggers = [
        ps.DrillTrigger(skill_id="closing", below=40),
        ps.DrillTrigger(skill_id="value", enabled=False),
    ]
    bars = scoring.thresholds(prefs)
    assert scoring.weak_skills({"closing": 45, "value": 10, "discovery": 50}, bars) == ["discovery"]
    assert {scoring.drill_minutes(n) for n in (0, 50, 59)} == {5, 4, 3}

    rubric = {
        "id": None,
        "name": "x",
        "pass_score": 70,
        "criteria": [
            {"name": "a", "weight": 3, "skill_key": "discovery"},
            {"name": "b", "weight": 1, "skill_key": "closing"},
        ],
    }
    out = s.Evaluation(
        summary="ok",
        criteria=[
            s.Grade(index=0, score=80, evidence="What budget have you set aside?", rationale=""),
            s.Grade(index=1, score=40, evidence="an invented sentence here", rationale=""),
        ],
        skills=[
            s.SkillGrade(skill="listening", score=None, evidence="", rationale="", drill_focus="")
        ],
    )
    r = scoring.assemble(rubric, out, BODY)
    assert r["score"] == 70 and r["passed"] and "listening" not in r["skills"]
    assert r["evidence"]["closing"]["quote"] == ""


def test_coach_drops_unsupported_claims():
    t = [
        {
            "id": uuid4(),
            "subject": "Call",
            "call_id": None,
            "occurred_at": datetime(2026, 12, 1, tzinfo=timezone.utc),
        }
    ]
    fake = s.Cited(point="p", touchpoint=0, quote="this was never said at all")
    out = s.CoachShape(
        summary="s",
        risks=[fake],
        strengths=[],
        next_steps=[],
        forecast_verdict="supported",
        forecast_reasoning="r",
        forecast_evidence=[fake],
        touchpoints=[],
        stakeholders=[],
        proposals=[],
    )
    got, _ = coach.shape(out, t, [BODY], [])
    assert got["risks"] == [] and got["forecast"]["verdict"] == "insufficient_evidence"
    d = {
        "status": "open",
        "forecast_category": "commit",
        "probability": None,
        "close_date": date(2026, 1, 1),
    }
    assert len(coach.forecast_flags(d, [], [], date(2026, 2, 1))) == 2


def test_review_payloads():
    ok = review.clean("crm_field", {"fields": [{"field": "value", "value": "$1,200"}]})
    assert ok["fields"][0]["value"] == "1200.00"
    for bad in ({"field": "close_date", "value": "soon"}, {"field": "owner_id", "value": "x"}):
        with pytest.raises(ValueError):
            review.clean("crm_field", {"fields": [bad]})
    with pytest.raises(ValueError):
        review.clean("email", {"to": ["a@b.co"], "subject": "a\nBcc: x@y.z", "body": "b"})


def test_whisper_and_candidate_view():
    out = whisper.shape(s.WhisperShape(kind="none", prompt="x", collateral=9), [{"id": 1}])
    assert out["prompt"] == "" and out["collateral"] is None
    row = {
        "title": "t",
        "company_name": "c",
        "candidate_name": "n",
        "status": "completed",
        "expires_at": None,
        "transcript_json": [],
        "max_turns": 5,
        "result_json": {"score": 90},
        "rubric_json": {},
        "org_id": uuid4(),
        "scenario_json": dict(buyer="b", buyer_title="", brief="", goal="", prompt="SECRET"),
    }
    view = hiring.public(row)
    assert "SECRET" not in str(view) and not {"result", "org_id", "rubric_json"} & set(view)


def test_webhook_signature():
    a, raw, ts = adapter("webhook_custom"), b'{"id": "1", "type": "ping"}', str(int(time.time()))
    sig = "sha256=" + hmac.new(b"k", ts.encode() + b"." + raw, hashlib.sha256).hexdigest()
    h = {"x-salesnest-timestamp": ts, "x-salesnest-signature": sig}
    assert a.verify_webhook(h, raw, "k", "")[0].id == "1"
    for headers, body, key in (
        (h, raw + b" ", "k"),
        (h, raw, "other"),
        ({**h, "x-salesnest-timestamp": "1000"}, raw, "k"),
    ):
        with pytest.raises(WebhookRejected):
            a.verify_webhook(headers, body, key, "")


def test_mcp_scopes_and_audit(monkeypatch):
    import asyncio

    import httpx
    from fastapi import FastAPI

    from app.features.revenue import connect_routes

    seen = []
    monkeypatch.setattr(mcp_server, "_audit", lambda g, n, a, o: seen.append((n, o)))
    g = mcp_auth.Grant(SimpleNamespace(), "read_only", "MCP:t", uuid4(), "mcp_api_keys")
    monkeypatch.setattr(mcp_auth, "authenticate", lambda h: g)
    app = FastAPI()
    app.include_router(connect_routes.router)

    def rpc(method, **params):
        msg = {"jsonrpc": "2.0", "method": method, "params": params}
        if not method.startswith("notifications/"):
            msg["id"] = 1

        async def go():
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://t"
            ) as c:
                return await c.post("/api/mcp", json=msg)

        return asyncio.run(go())

    tools = rpc("tools/list").json()["result"]["tools"]
    assert len(tools) == 10 and sum(not t["annotations"]["readOnlyHint"] for t in tools) == 5
    assert rpc("tools/call", name="assign_drill", arguments={}).status_code == 403
    bad = rpc("tools/call", name="search_calls", arguments={"days": 0}).json()["result"]
    assert bad["isError"] and bad["structuredContent"]["error"]["code"] == "invalid_arguments"
    assert seen == [("assign_drill", "denied_scope"), ("search_calls", "invalid")]
    assert rpc("notifications/initialized").status_code == 202


def test_oauth_redirects():
    assert mcp_auth.valid_redirect("https://claude.ai/api/mcp/auth_callback")
    assert mcp_auth.valid_redirect("http://127.0.0.1:33418/callback")
    for bad in (
        "http://evil.test/cb",
        "javascript:alert(1)",
        "https://a@b.test/",
        "https://x.test/#f",
    ):
        assert not mcp_auth.valid_redirect(bad)
    assert mcp_auth.challenge_of("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") == (
        "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    )


def test_trace_context():
    tid, parent, nxt = trace_context(f"00-{'a' * 32}-{'b' * 16}-01")
    assert tid == "a" * 32 and parent == "b" * 16 and nxt.startswith(f"00-{tid}-")
    assert trace_context(f"00-{'0' * 32}-{'b' * 16}-01")[1] == ""
