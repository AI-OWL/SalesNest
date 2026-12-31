import asyncio
from datetime import timedelta
from uuid import uuid4

import pytest

from app.features.admin_portal import connector_tools as ct
from app.features.admin_portal import connectors as cx
from app.workspace.contracts import ConnectorCredentials

ORG = uuid4()
OPEN = dict(background=False, shared=False, hide_clients=False)


def conn(app="notion", mode="personal", **tools):
    return cx.Conn(uuid4(), ORG, ct.APPS[app], mode, "x", {"tools": tools} if tools else {})


def test_permissions_default_to_blocked_and_follow_dependencies():
    notion = ct.APPS["notion"]
    assert set(cx.effective(notion, None).values()) == {"block"}
    assert cx.effective(notion, {"search": "ask", "read": "allow"})["read"] == "ask"
    assert cx.effective(notion, {"read": "allow", "users": "root"}) == {
        "search": "block",
        "read": "block",
        "users": "block",
    }
    with pytest.raises(ValueError):
        cx._checked(notion, {"write": "allow"})
    with pytest.raises(ValueError):
        cx._checked(notion, {"search": "block"})


def test_personal_and_approval_tools_stay_out_of_background():
    mine = conn(search="allow", read="ask")
    team = conn(mode="workspace", search="allow", read="ask")
    assert cx.usable([conn()], **OPEN) == {}
    assert cx.usable([team, mine], **OPEN)["notion.search"][0] is mine
    assert cx.usable([mine], **{**OPEN, "shared": True}) == {}
    bg = cx.usable([mine, team], **{**OPEN, "background": True})
    assert list(bg) == ["notion.search"] and bg["notion.search"][0] is team
    assert cx.usable([conn("hubspot", deals="allow")], **{**OPEN, "hide_clients": True}) == {}


def test_calls_respect_permissions_and_approval_scope():
    tools = cx.usable([conn(search="allow", read="ask")], **OPEN)
    calls = [
        {"tool": "notion.users", "query": ""},
        {"tool": "notion.search", "query": "a' OR"},
        {"tool": "notion.read", "query": "pricing"},
        {"tool": "notion.read", "query": "x"},
    ]
    go, ask = cx.split_calls(calls, tools)
    assert [c["tool"] for c in go] == ["notion.search"] and go[0]["query"] == "a OR"
    assert [c["tool"] for c in ask] == ["notion.read"]
    ok = frozenset({"notion.read"})
    assert cx.split_calls(ask, tools, ok)[0] == ask
    other = cx.usable([conn(mode="workspace", search="allow", read="ask")], **OPEN)
    assert cx.split_calls(ask, other, ok)[0] == []


def test_approval_expires_and_only_covers_latest_turn():
    now = cx.now_utc()
    msgs = [
        {"role": "user", "draft": {"pending": [{"tool": "t"}]}},
        {"role": "assistant", "created_at": now},
    ]
    assert cx.waiting(msgs)
    assert cx.waiting([msgs[0], {**msgs[1], "created_at": now - timedelta(hours=1)}]) is None
    assert cx.waiting(msgs + [{"role": "user", "draft": None}, msgs[1]]) is None


def test_excerpt_keeps_matching_passage():
    body = "a" * 5000 + " refunds take ten days " + "b" * 5000
    assert "refunds" in cx.excerpt(body, "refunds", 1600)


def test_provider_inputs_are_validated(monkeypatch):
    seen = []

    async def fake(url, creds, **kw):
        seen.append(kw["params"]["q"])
        return {"records": []}

    monkeypatch.setattr(ct, "_get", fake)
    creds = ConnectorCredentials(
        access_token="t", extra={"instance_url": "https://acme.my.salesforce.com"}
    )
    asyncio.run(ct._sf_opps(creds, "x' OR Id != '", 5))
    assert "Name LIKE '%x%'" in seen[0] and "!=" not in seen[0]
    creds.extra["instance_url"] = "https://evil.example"
    with pytest.raises(ct.ConnectorError):
        asyncio.run(ct._sf_opps(creds, "", 5))
    with pytest.raises(ValueError):
        asyncio.run(ct._drive_read(creds, "../../about"))
    with pytest.raises(ValueError):
        asyncio.run(ct._notion_read(creds, "users"))


def test_catalog_is_consistent():
    for app in ct.APPS.values():
        ids = [t.id for t in app.tools]
        assert len(ids) == len(set(ids))
        assert all(t.needs is None or t.needs in ids for t in app.tools)
        assert any(t.default != "block" for t in app.tools)
        assert isinstance(ct.oauth_ready(app.id), bool)
