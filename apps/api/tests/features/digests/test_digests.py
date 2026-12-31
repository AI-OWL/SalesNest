from datetime import date, datetime, timedelta, timezone
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.core.config import settings
from app.features.admin_portal.service import Act
from app.features.digests import aggregator, deliveries, routes
from app.features.digests import schemas as s
from app.features.digests import service, synthesizer

NY = ZoneInfo("America/New_York")
NOW = datetime(2026, 12, 30, 23, 30, tzinfo=timezone.utc)  # 6:30 PM in New York


def item(**kw):
    base = dict(source_type="call", source_id="c1", title="Acme", score=62, href="/x")
    return s.ItemOut(**{**base, **kw})


def section(*items):
    return s.SectionOut(key="calls", title="Calls", count=len(items), items=list(items))


def digest(**kw):
    base = dict(
        id=uuid4(),
        org_id=uuid4(),
        user_id=uuid4(),
        role_scope="rep",
        cadence="morning",
        digest_date=date(2026, 12, 30),
        window_start=NOW - timedelta(days=1),
        window_end=NOW,
        status="ready",
        sections=[section(item())],
        created_at=NOW,
    )
    return s.DigestOut(**{**base, **kw})


def test_windows_follow_local_days_across_dst():
    w = aggregator.window_for("morning", date(2026, 11, 2), NY, NOW)
    assert w.end - w.start == timedelta(hours=25)
    assert w.meetings[0] == w.end
    e = aggregator.window_for("evening", date(2026, 12, 30), NY, NOW)
    assert e.start == datetime(2026, 12, 30, 5, tzinfo=timezone.utc) and e.end == NOW
    assert e.meetings[0] == datetime(2026, 12, 31, 5, tzinfo=timezone.utc)


def test_due_slot_grace_and_midnight():
    assert service.due_slot("America/New_York", 18, NOW).hour == 18
    assert service.due_slot("America/New_York", 19, NOW) is None
    assert service.due_slot("America/New_York", 15, NOW) is None
    late = datetime(2026, 12, 31, 1, tzinfo=timezone.utc)
    assert service.due_slot("UTC", 23, late).date() == date(2026, 12, 30)
    assert service.due_slot("Not/AZone", 18, NOW) is not None


def test_empty_sections_are_dropped_and_long_ones_capped():
    d = aggregator.Digest()
    d.add("a", "A", [])
    d.add("b", "B", [item()] * 8)
    assert [(x.key, x.count, len(x.items)) for x in d.sections] == [("b", 8, 5)]


def test_skill_misses_and_objections():
    a = Act(uuid4(), True, uuid4(), NOW, skills={"closing": 40, "discovery": 90})
    b = Act(uuid4(), True, uuid4(), NOW, skills={"closing": 60})
    a.objections = [("Too expensive", False), ("Too expensive", True)]
    assert [(k, m, c.id) for k, m, c in aggregator.skill_misses([a, b], 70)] == [
        ("closing", 50, a.id)
    ]
    assert [n for _, n, _, _ in aggregator.top_objections([a, b])] == [1]


def test_synthesis_keeps_only_grounded_text():
    secs = [section(item(), item(source_id="c2", score=None))]
    out = s.SynthesisShape.model_validate(
        {
            "sections": [
                {
                    "key": "calls",
                    "headline": "Acme scored 62",
                    "actions": [
                        {"ref": "i0", "action": "Review the Acme call"},
                        {"ref": "i1", "action": "Call 7 people"},
                        {"ref": "i9", "action": "Invented"},
                    ],
                },
                {"key": "made_up", "headline": "Nope", "actions": []},
            ]
        }
    )
    assert synthesizer.apply(secs, synthesizer.facts_of(secs, {}), out) == 2
    assert secs[0].headline == "Acme scored 62"
    assert [i.action for i in secs[0].items] == ["Review the Acme call", None]


def test_synthesis_failure_leaves_digest_intact(monkeypatch):
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "test")
    monkeypatch.setattr(synthesizer, "_ask", lambda *a: 1 / 0)
    secs = [section(item())]
    assert synthesizer.synthesize(secs, {}, "rep") is None
    assert secs[0].headline is None


def test_rendering_escapes_content(monkeypatch):
    monkeypatch.setattr(settings, "FRONTEND_URL", "https://app.test")
    d = digest(sections=[section(item(title="<!channel> <script>", detail="a & b"))])
    blocks = str(deliveries.slack_blocks(d))
    assert "<!channel>" not in blocks and "<https://app.test/x|" in blocks
    assert "<script>" not in deliveries.email_html(d)


def test_personal_digests_only_go_to_a_dm(monkeypatch):
    calls = []

    def fake(token, method, **kw):
        calls.append((method, kw))
        return {"user": {"id": "U1"}, "channel": "D1", "ts": "1.2"}

    monkeypatch.setattr(deliveries, "_slack_call", fake)
    assert deliveries.send_slack(digest(), deliveries.Slack("t"), "C0PUBLIC1", "a@b.c") == "D1:1.2"
    assert calls[1][1]["json"]["channel"] == "U1"
    hook = deliveries.Slack(webhook="https://hooks.slack.com/x")
    assert deliveries.slack_target(hook, "rep") is None
    assert deliveries.slack_target(hook, "admin") == "webhook"


def test_schedule_validation():
    ok = dict(timezone="UTC", run_hour=8, channels=["in_app", "in_app"], enabled=True)
    assert s.ScheduleUpdate(**ok).channels == ["in_app"]
    for bad in ({"timezone": "Mars/Base"}, {"run_hour": 24}, {"channels": []}, {"org_id": "x"}):
        with pytest.raises(ValidationError):
            s.ScheduleUpdate(**{**ok, **bad})


def test_manager_loses_digests_outside_current_scope():
    a, b = uuid4(), uuid4()
    aud = service.Audience(uuid4(), uuid4(), "manager", frozenset({a}))
    assert aud.can_read({"scope_rep_ids": [a]})
    assert not aud.can_read({"scope_rep_ids": [a, b]})


def test_cron_requires_secret(monkeypatch):
    def status(secret):
        with pytest.raises(HTTPException) as e:
            routes.run_cron(secret)
        return e.value.status_code

    monkeypatch.setattr(service, "run_due", lambda: s.CronRunOut(due=1, generated=1))
    monkeypatch.setattr(settings, "CRON_SECRET", "")
    assert status("anything") == 503
    monkeypatch.setattr(settings, "CRON_SECRET", "s3cret")
    assert status(None) == status("nope") == 401
    assert routes.run_cron("s3cret").generated == 1


def test_blockers_use_each_customers_latest_call():
    def call(days, won, outcome=None, who="Acme"):
        return Act(
            uuid4(),
            True,
            uuid4(),
            NOW - timedelta(days=days),
            title=who,
            objections=[("I need to check with my wife", won)],
            extra={"outcome": outcome},
        )

    newest = call(0, False)
    found = aggregator.open_blockers(
        [call(2, False), newest, call(1, False, who="Beta"), call(0, True, who="Beta")]
    )
    assert [i.source_id for i in found] == [str(newest.id)]


def test_update_schedule_saves_and_guards_slack(monkeypatch):
    import json
    from contextlib import nullcontext

    aud = service.Audience(uuid4(), uuid4(), "rep")
    row = dict(
        id=uuid4(),
        org_id=aud.org_id,
        user_id=aud.user_id,
        role_scope="rep",
        cadence="morning",
        timezone="UTC",
        run_hour=8,
        channels_json=["in_app"],
        enabled=False,
        updated_at=NOW,
    )

    def one(db, sql, **p):
        if "UPDATE" in sql:
            return {**row, "run_hour": p["h"], "channels_json": json.loads(p["ch"])}
        return row

    monkeypatch.setattr(service, "get_db_session", nullcontext)
    monkeypatch.setattr(service, "audience", lambda db, auth: aud)
    monkeypatch.setattr(service, "one", one)
    monkeypatch.setattr(deliveries, "slack_for", lambda db, org: deliveries.Slack())
    body = s.ScheduleUpdate(timezone="UTC", run_hour=7, channels=["in_app"], enabled=True)
    assert service.update_schedule(None, row["id"], body).run_hour == 7
    with pytest.raises(PermissionError):
        service.update_schedule(
            None, row["id"], body.model_copy(update={"slack_channel_id": "C0123ABCD"})
        )
    with pytest.raises(ValueError):
        service.update_schedule(None, row["id"], body.model_copy(update={"channels": ["slack"]}))


def test_forecast_items_once_per_deal_and_private():
    deal, rep = uuid4(), uuid4()
    base = dict(deal_id=deal, deal="Acme", owner_id=rep, forecast_category="commit")
    queue = [
        {
            **base,
            "kind": "forecast",
            "p": {"forecast_category": "best_case"},
            "evidence_json": [{"quote": "We need to wait"}],
            "created_at": NOW,
        }
    ]
    coach = {"forecast": {"verdict": "unsupported", "reasoning": "No buyer"}}
    coached = [{**base, "coach": coach, "coach_at": NOW}]
    (it,) = aggregator.forecast_items(queue, coached)
    assert it.detail == "Commit → best case · “We need to wait”"
    assert it.href == f"/app/deals/{deal}"
    (hidden,) = aggregator.forecast_items(queue, coached, {rep: "Ben"}, hide=True)
    assert hidden.title == "Ben" and "wait" not in hidden.detail
    assert aggregator.forecast_items([], coached)[0].detail.endswith("No buyer")
