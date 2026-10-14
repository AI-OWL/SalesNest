"""Feed cache must not serve stale read/dismiss state written by another API instance."""

import uuid
from types import SimpleNamespace

import pytest

from app.features.client_compat import notification_feed as nf


@pytest.fixture
def builds(monkeypatch):
    calls = []

    def fake_build(db, user_id, profile):
        inbox = (profile.onboarding_data or {}).get(nf.INBOX_KEY) or {}
        read = set(inbox.get("read_ids") or [])
        calls.append(1)
        return [{"id": "n1", "type": "dna_gaps", "is_read": "n1" in read}]

    monkeypatch.setattr(nf, "build_notifications", fake_build)
    monkeypatch.setattr(nf, "_sync_invitation_statuses", lambda *a, **k: 0)
    monkeypatch.setattr(nf, "_flock_items", lambda *a, **k: [])
    nf._feed_cache.clear()
    yield calls
    nf._feed_cache.clear()


def _profile(read_ids):
    return SimpleNamespace(onboarding_data={nf.INBOX_KEY: {"read_ids": list(read_ids)}})


def test_cache_hit_when_inbox_state_unchanged(builds):
    uid = uuid.uuid4()
    nf.build_notifications_cached(None, uid, _profile([]))
    nf.build_notifications_cached(None, uid, _profile([]))
    assert len(builds) == 1


def test_read_on_another_instance_invalidates_cache(builds):
    uid = uuid.uuid4()
    first = nf.build_notifications_cached(None, uid, _profile([]))
    assert first[0]["is_read"] is False
    # Another instance marked n1 read; this instance never saw the invalidate call.
    second = nf.build_notifications_cached(None, uid, _profile(["n1"]))
    assert second[0]["is_read"] is True
    assert len(builds) == 2


def test_callers_cannot_mutate_cached_items(builds):
    uid = uuid.uuid4()
    out = nf.build_notifications_cached(None, uid, _profile([]))
    out[0]["is_read"] = True
    again = nf.build_notifications_cached(None, uid, _profile([]))
    assert again[0]["is_read"] is False
