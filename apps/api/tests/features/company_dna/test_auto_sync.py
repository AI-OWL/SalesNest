import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

from app.features.company_dna import crm_refresh, scheduler
from app.features.company_dna.service import merge_web_snapshot
from app.features.crm import data as crm_data
from app.features.crm import deal_enrichment
from app.features.crm.deal_enrichment import DealRecord
from app.features.hatch_ai import deep_enrichment
from app.features.workspace.ingestion_service import advance_cursor, sync_due
from app.workspace.ingestion.idempotency import event_changed

NOW = datetime(2026, 12, 30, 12, tzinfo=timezone.utc)


def _deal(i="1", stage="open"):
    return DealRecord(i, "Deal", stage, "open", 100.0, None, None)


def test_schedule_and_fingerprint():
    assert scheduler.check_interval("Every 15 minutes") == timedelta(minutes=15)
    assert scheduler.check_interval("Every 3 hours") == timedelta(hours=3)
    assert scheduler.check_interval("Every 1 minute") == timedelta(minutes=15)
    assert scheduler.check_interval(None) == timedelta(hours=1)
    assert not scheduler.is_due({}, NOW)
    on = {"auto_sync_enabled": True}
    assert scheduler.is_due(on, NOW)
    assert not scheduler.is_due({**on, "auto_sync_checked_at": NOW.isoformat()}, NOW)
    fp = scheduler.deals_fingerprint
    assert fp([_deal("1"), _deal("2")]) == fp([_deal("2"), _deal("1")])
    assert fp([_deal()]) != fp([_deal(stage="won")])


def test_enriches_only_when_deals_change(monkeypatch):
    state = {"auto_sync_enabled": True}
    deals = [_deal()]
    job = AsyncMock()
    monkeypatch.setattr(scheduler, "_patch_mapping", lambda o, p, patch: state.update(patch))
    monkeypatch.setattr(
        deal_enrichment, "pull_deals_for_org", AsyncMock(side_effect=lambda *a, **k: deals)
    )
    monkeypatch.setattr(crm_refresh, "get_dna_crm_refresh_settings", lambda o: {})
    monkeypatch.setattr(crm_refresh, "merge_dna_crm_refresh_settings", MagicMock())
    monkeypatch.setattr(crm_refresh, "run_refresh_dna_from_crm_job", job)
    monkeypatch.setattr(
        deep_enrichment, "get_crm_enrichment_status_for_admin", lambda o: {"status": "complete"}
    )
    monkeypatch.setattr(crm_data.CRMData, "update_deal_sync_metadata", AsyncMock())
    org = uuid4()

    def run(hours):
        return asyncio.run(
            scheduler.sync_crm_if_changed(org, "hubspot", dict(state), NOW + timedelta(hours=hours))
        )

    assert run(0)
    assert not run(2)
    deals[0] = _deal(stage="won")
    assert run(3)
    assert job.await_count == 2


def _event(**kw):
    base = dict(event_type="drive.file_modified", snippet="Deck", payload={}, occurred_at=NOW)
    return SimpleNamespace(**{**base, **kw})


def test_workspace_change_detection():
    assert not event_changed(_event(), _event(payload={"structured": {"x": 1}}))
    assert event_changed(_event(), _event(occurred_at=NOW + timedelta(minutes=1)))
    crm = dict(event_type="crm.deal", payload={"stage": "a"})
    assert not event_changed(_event(**crm), _event(**crm, occurred_at=NOW + timedelta(1)))
    assert event_changed(_event(**crm), _event(event_type="crm.deal", payload={"stage": "b"}))
    assert not event_changed(
        _event(event_type="gmail.message"), _event(event_type="gmail.message", snippet="x")
    )

    cur = advance_cursor("google_drive", {"page_token": "t"}, _event())
    cur = advance_cursor("google_drive", cur, _event(occurred_at=NOW - timedelta(days=1)))
    assert cur == {"modified_after": NOW.isoformat()}
    assert sync_due(SimpleNamespace(status="connected", last_sync_at=None), NOW)
    assert not sync_due(
        SimpleNamespace(status="error", last_sync_at=NOW - timedelta(minutes=30)), NOW
    )


def test_website_resync_replaces_snapshot():
    url = "https://acme.com/pricing"
    pd = merge_web_snapshot("Intro", url, "old") + "\n\n— Document snapshot (a.pdf):\ndoc"
    pd = merge_web_snapshot(pd, url, "new")
    assert "old" not in pd and "new" in pd and "doc" in pd
    assert merge_web_snapshot(pd, url, "new") == pd
