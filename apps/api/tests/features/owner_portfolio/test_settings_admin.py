"""Unit tests for Settings & Admin algorithms (pure, no DB)."""

from datetime import datetime, timedelta, timezone

from app.features.owner_portfolio.settings_admin.algorithms import (
    filter_stores,
    filter_sync_log,
    filter_users,
    is_inactive,
    merge_region_warning,
    normalize_role,
    permission_summary,
    relative_sync_phrase,
    sort_users,
    summarize_users,
    sync_health_line,
)
from app.features.owner_portfolio.settings_admin.types import UserRole, UserStatus

NOW = datetime(2026, 9, 9, 15, 0, tzinfo=timezone.utc)


def test_normalize_manager_alias_to_admin():
    assert normalize_role("Manager") == UserRole.ADMIN.value
    assert normalize_role("manager") == UserRole.ADMIN.value
    assert normalize_role("admin") == UserRole.ADMIN.value
    assert normalize_role("salesrep") == UserRole.SALESREP.value


def test_permission_summary_plain_language():
    admin = permission_summary("manager")
    assert any("DNA" in c or "Hatch" in c for c in admin["can"])
    assert any("billing" in c.lower() for c in admin["cannot"])


def test_summarize_users_counts():
    users = [
        {"role": "owner", "status": "active", "last_login_at": NOW},
        {"role": "admin", "status": "active", "last_login_at": NOW - timedelta(days=40)},
        {"role": "salesrep", "status": "invited", "last_login_at": None},
        {"role": "salesrep", "status": "active", "last_login_at": NOW - timedelta(days=2)},
    ]
    summary = summarize_users(users, now=NOW)
    assert summary["total"] == 4
    assert summary["by_role"]["owner"] == 1
    assert summary["by_role"]["admin"] == 1
    assert summary["by_role"]["salesrep"] == 2
    assert summary["pending_invitations"] == 1
    assert summary["inactive_30d"] == 1
    assert "owner" in summary["headline"]


def test_is_inactive_threshold():
    assert is_inactive(NOW - timedelta(days=31), status="active", now=NOW)
    assert not is_inactive(NOW - timedelta(days=5), status="active", now=NOW)
    assert not is_inactive(None, status="invited", now=NOW)
    assert is_inactive(None, status="active", now=NOW)


def test_filter_and_sort_users():
    users = [
        {
            "name": "Alice",
            "email": "a@x.com",
            "role": "admin",
            "status": "active",
            "assigned_store_ids": ["s1"],
            "last_login_at": NOW,
        },
        {
            "name": "Bob",
            "email": "b@x.com",
            "role": "salesrep",
            "status": "invited",
            "assigned_store_ids": ["s2"],
            "last_login_at": None,
        },
    ]
    filtered = filter_users(users, query="bob", role="salesrep", status="invited")
    assert len(filtered) == 1
    assert filtered[0]["name"] == "Bob"
    sorted_rows = sort_users(users, sort_key="name", descending=True)
    assert sorted_rows[0]["name"] == "Bob"


def test_filter_stores_hides_archived_by_default():
    stores = [
        {"name": "North", "status": "active", "region_id": "r1"},
        {"name": "Closed", "status": "archived", "region_id": "r1"},
    ]
    assert len(filter_stores(stores)) == 1
    assert len(filter_stores(stores, show_archived=True)) == 2
    assert len(filter_stores(stores, status="archived", show_archived=True)) == 1


def test_sync_health_and_relative_phrase():
    assert sync_health_line(processed=350, failed=0, failure_reasons=[]) is None
    line = sync_health_line(
        processed=350, failed=8, failure_reasons=["a missing required field"]
    )
    assert line and "342 of 350" in line and "8 record" in line
    assert "12 minute" in relative_sync_phrase(NOW - timedelta(minutes=12), now=NOW)
    assert relative_sync_phrase(None, now=NOW) == "Never synced"


def test_merge_region_warning():
    msg = merge_region_warning("East", "West", 3)
    assert "East" in msg and "West" in msg and "benchmarking" in msg


def test_filter_sync_log():
    events = [
        {"timestamp": NOW.isoformat(), "status": "success"},
        {"timestamp": (NOW - timedelta(days=2)).isoformat(), "status": "failed"},
    ]
    assert len(filter_sync_log(events, status="failed")) == 1
    assert len(filter_sync_log(events, start=NOW - timedelta(hours=1))) == 1
