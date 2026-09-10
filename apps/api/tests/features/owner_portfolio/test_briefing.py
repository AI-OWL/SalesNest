"""Unit tests for Agent Briefing algorithms (pure, no DB)."""

from datetime import datetime, timedelta, timezone

from app.features.owner_portfolio.briefing.algorithms import (
    detect_recurrence,
    filter_digest,
    group_digest_by_day,
    is_sticky_pinned,
    relative_day_bucket,
    resolution_summary,
    sort_action_queue,
    sort_digest_entries,
    topic_for_risk_type,
)
from app.features.owner_portfolio.briefing.history import history_ledger
from app.features.owner_portfolio.briefing.types import PIN_SEVERITY_THRESHOLD

NOW = datetime(2026, 9, 9, 15, 0, tzinfo=timezone.utc)  # Wednesday


def test_relative_day_buckets():
    assert relative_day_bucket(NOW, now=NOW) == "today"
    assert relative_day_bucket(NOW - timedelta(days=1), now=NOW) == "yesterday"
    # Week starts Monday Sept 7; Monday is this_week (not yesterday)
    monday = NOW - timedelta(days=2)
    assert relative_day_bucket(monday, now=NOW) == "this_week"
    assert relative_day_bucket(NOW - timedelta(days=10), now=NOW) == "earlier"


def test_sticky_pin_threshold():
    assert is_sticky_pinned(
        read_status="unread",
        severity=PIN_SEVERITY_THRESHOLD,
        snooze_until=None,
        now=NOW,
    )
    assert not is_sticky_pinned(
        read_status="read",
        severity=4,
        snooze_until=None,
        now=NOW,
    )
    assert not is_sticky_pinned(
        read_status="unread",
        severity=2,
        snooze_until=None,
        now=NOW,
    )
    assert not is_sticky_pinned(
        read_status="unread",
        severity=4,
        snooze_until=NOW + timedelta(days=3),
        now=NOW,
    )


def test_sort_digest_pins_high_severity_unread_above_newer_low():
    old_high = {
        "id": "a",
        "read_status": "unread",
        "severity": 4,
        "timestamp": NOW - timedelta(days=3),
        "snooze_until": None,
    }
    new_low = {
        "id": "b",
        "read_status": "unread",
        "severity": 2,
        "timestamp": NOW - timedelta(hours=1),
        "snooze_until": None,
    }
    mid_read = {
        "id": "c",
        "read_status": "read",
        "severity": 4,
        "timestamp": NOW - timedelta(hours=2),
        "snooze_until": None,
    }
    ordered = sort_digest_entries(
        [new_low, mid_read, old_high],
        get_read_status=lambda e: e["read_status"],
        get_severity=lambda e: e["severity"],
        get_timestamp=lambda e: e["timestamp"],
        get_id=lambda e: e["id"],
        get_snooze_until=lambda e: e["snooze_until"],
        now=NOW,
    )
    assert [e["id"] for e in ordered] == ["a", "b", "c"]


def test_group_digest_preserves_order_within_buckets():
    entries = [
        {"id": "1", "timestamp": NOW - timedelta(hours=2)},
        {"id": "2", "timestamp": NOW - timedelta(hours=1)},
        {"id": "3", "timestamp": NOW - timedelta(days=10)},
    ]
    groups = group_digest_by_day(entries, get_timestamp=lambda e: e["timestamp"], now=NOW)
    labels = [g[0] for g in groups]
    assert labels[0] == "Today"
    assert [e["id"] for e in groups[0][1]] == ["1", "2"]
    assert labels[-1] == "Earlier"


def test_filter_digest_status_and_search():
    entries = [
        {
            "id": "1",
            "store_id": "s1",
            "topic": "people",
            "read_status": "unread",
            "snooze_until": None,
            "text": "Store A manager lag",
        },
        {
            "id": "2",
            "store_id": "s2",
            "topic": "training",
            "read_status": "read",
            "snooze_until": NOW + timedelta(days=2),
            "text": "Store B readiness",
        },
    ]
    unread = filter_digest(
        entries,
        store_ids=None,
        topics=None,
        status="unread",
        query="",
        get_store_id=lambda e: e["store_id"],
        get_topic=lambda e: e["topic"],
        get_read_status=lambda e: e["read_status"],
        get_snooze_until=lambda e: e["snooze_until"],
        get_text=lambda e: e["text"],
        now=NOW,
    )
    assert [e["id"] for e in unread] == ["1"]

    snoozed = filter_digest(
        entries,
        store_ids=None,
        topics={"training"},
        status="snoozed",
        query="readiness",
        get_store_id=lambda e: e["store_id"],
        get_topic=lambda e: e["topic"],
        get_read_status=lambda e: e["read_status"],
        get_snooze_until=lambda e: e["snooze_until"],
        get_text=lambda e: e["text"],
        now=NOW,
    )
    assert [e["id"] for e in snoozed] == ["2"]


def test_sort_action_queue_by_expiry_then_impact():
    items = [
        {"id": "late", "expires_at": NOW + timedelta(days=10), "impact": 90},
        {"id": "soon", "expires_at": NOW + timedelta(days=1), "impact": 10},
        {"id": "soon_big", "expires_at": NOW + timedelta(days=1), "impact": 50},
        {"id": "none", "expires_at": None, "impact": 100},
    ]
    ordered = sort_action_queue(
        items,
        get_expires_at=lambda i: i["expires_at"],
        get_impact=lambda i: i["impact"],
        get_id=lambda i: i["id"],
        now=NOW,
    )
    assert [i["id"] for i in ordered] == ["soon_big", "soon", "late", "none"]


def test_resolution_summary_and_recurrence():
    records = [
        {"outcome": "resolved", "days_open": 5, "resolved_at": NOW},
        {"outcome": "resolved", "days_open": 20, "resolved_at": NOW},
        {"outcome": "still_open", "days_open": 3, "resolved_at": None},
        {"outcome": "recurred", "days_open": 14, "resolved_at": NOW},
    ]
    summary = resolution_summary(
        records,
        get_outcome=lambda r: r["outcome"],
        get_days_open=lambda r: r["days_open"],
        get_resolved_at=lambda r: r["resolved_at"],
        within_days=14,
    )
    # resolved with days<=14: first + recurred (counts as resolved_at set) = 2 of 4 → 50%
    assert summary["total_count"] == 4
    assert summary["resolution_rate_within_window"] == 50.0
    assert summary["recurrence_rate"] == 25.0
    assert summary["avg_days_to_resolution"] == round((5 + 20 + 14) / 3, 1)

    prior = [
        {
            "id": "old",
            "store_id": "s1",
            "alert_type": "Ramp Delay",
            "date": NOW - timedelta(days=20),
            "outcome": "resolved",
        }
    ]
    link = detect_recurrence(
        prior,
        store_id="s1",
        alert_type="Ramp Delay",
        raised_at=NOW,
        get_store_id=lambda r: r["store_id"],
        get_alert_type=lambda r: r["alert_type"],
        get_date=lambda r: r["date"],
        get_outcome=lambda r: r["outcome"],
        get_id=lambda r: r["id"],
        window_days=60,
    )
    assert link == "old"
    assert (
        detect_recurrence(
            prior,
            store_id="s1",
            alert_type="Ramp Delay",
            raised_at=NOW,
            get_store_id=lambda r: r["store_id"],
            get_alert_type=lambda r: r["alert_type"],
            get_date=lambda r: r["date"],
            get_outcome=lambda r: r["outcome"],
            get_id=lambda r: r["id"],
            window_days=10,
        )
        is None
    )


def test_topic_for_risk_type():
    assert topic_for_risk_type("Turnover exposure") == "turnover"
    assert topic_for_risk_type("Manager disengagement") == "people"
    assert topic_for_risk_type("Ramp delay") == "training"


def test_history_ledger_does_not_invent_closed_tickets():
    persisted = [
        {
            "id": "ah_real",
            "store_id": "s1",
            "alert_type": "Ramp Delay",
            "outcome": "resolved",
            "date": NOW.isoformat(),
        }
    ]
    digest = [
        {
            "id": "be_open",
            "store_id": "s2",
            "store_name": "North",
            "alert_type": "Turnover Risk",
            "timestamp": NOW.isoformat(),
            "headline": "North — turnover",
            "read_status": "unread",
        }
    ]
    rows = history_ledger(digest_entries=digest, persisted=persisted)
    ids = {r["id"] for r in rows}
    assert "ah_real" in ids
    assert "ah_open_be_open" not in ids
    assert len(rows) == 1
