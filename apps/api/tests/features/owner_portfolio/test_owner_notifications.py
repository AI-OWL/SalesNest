"""Owner notification dispatcher rules (pure, no DB)."""

from datetime import datetime, timedelta, timezone

from app.features.client_compat.notification_feed import notification_visible_for_role
from app.features.owner_portfolio.notifications.algorithms import (
    COOLDOWN,
    cooldown_elapsed,
    cooldown_key,
    in_quiet_hours,
    master_muted,
    resolve_owner_timezone,
    should_deliver,
    sort_events_worst_first,
    trigger_from_alert_type,
    weekly_digest_due,
)


def test_cooldown_is_24h():
    now = datetime(2026, 9, 11, 15, 0, tzinfo=timezone.utc)
    last = (now - timedelta(hours=23)).isoformat()
    assert not cooldown_elapsed(last, now)
    last2 = (now - timedelta(hours=24, minutes=1)).isoformat()
    assert cooldown_elapsed(last2, now)
    assert COOLDOWN == timedelta(hours=24)


def test_cooldown_key_is_store_and_type():
    assert cooldown_key("s1", "turnover_risk") != cooldown_key("s1", "store_health_change")
    assert cooldown_key("s1", "turnover_risk") != cooldown_key("s2", "turnover_risk")


def test_quiet_hours_owner_timezone_overnight():
    # 02:00 America/New_York in January is 07:00 UTC
    now = datetime(2026, 1, 15, 7, 0, tzinfo=timezone.utc)
    assert in_quiet_hours(now, tz_name="America/New_York", start="21:00", end="07:00")
    # 16:00 Eastern = 21:00 UTC
    afternoon = datetime(2026, 1, 15, 21, 0, tzinfo=timezone.utc)
    assert not in_quiet_hours(afternoon, tz_name="America/New_York", start="21:00", end="07:00")


def test_resolve_timezone_ignores_region_labels():
    assert resolve_owner_timezone("Texas", "not-a-zone") == "America/New_York"
    assert resolve_owner_timezone("America/Chicago") == "America/Chicago"


def test_master_mute():
    now = datetime(2026, 9, 11, 12, 0, tzinfo=timezone.utc)
    assert master_muted((now + timedelta(hours=2)).isoformat(), now)
    assert not master_muted((now - timedelta(hours=1)).isoformat(), now)


def test_should_not_send_sms():
    trigger = {"enabled": True, "channels": {"sms": True, "email": True, "in_app": True}}
    now = datetime(2026, 9, 11, 15, 0, tzinfo=timezone.utc)
    assert not should_deliver(
        trigger=trigger,
        now_utc=now,
        last_sent_iso=None,
        quiet=False,
        muted=False,
        high_severity=True,
        exempt_high_severity=True,
        channel="sms",
    )


def test_quiet_hours_exempt_high_severity():
    trigger = {"enabled": True, "channels": {"in_app": True, "email": False, "sms": False}}
    now = datetime(2026, 9, 11, 15, 0, tzinfo=timezone.utc)
    assert should_deliver(
        trigger=trigger,
        now_utc=now,
        last_sent_iso=None,
        quiet=True,
        muted=False,
        high_severity=True,
        exempt_high_severity=True,
        channel="in_app",
    )
    assert not should_deliver(
        trigger=trigger,
        now_utc=now,
        last_sent_iso=None,
        quiet=True,
        muted=False,
        high_severity=False,
        exempt_high_severity=True,
        channel="in_app",
    )


def test_sort_events_worst_first():
    now = datetime(2026, 9, 11, 15, 0, tzinfo=timezone.utc)
    events = [
        {"id": "a", "severity": 2, "timestamp": now.isoformat()},
        {"id": "b", "severity": 5, "timestamp": (now - timedelta(hours=3)).isoformat()},
        {"id": "c", "severity": 5, "timestamp": now.isoformat()},
    ]
    ordered = sort_events_worst_first(events)
    assert [e["id"] for e in ordered] == ["c", "b", "a"]


def test_trigger_from_alert_type():
    assert trigger_from_alert_type("Turnover Risk") == "turnover_risk"
    assert trigger_from_alert_type("Manager disengagement") == "manager_disengagement"
    assert trigger_from_alert_type("DNA Staleness") == "dna_staleness"


def test_weekly_digest_due():
    now = datetime(2026, 9, 11, 15, 0, tzinfo=timezone.utc)
    assert weekly_digest_due(None, now, "weekly")
    assert not weekly_digest_due((now - timedelta(days=3)).isoformat(), now, "weekly")
    assert weekly_digest_due((now - timedelta(days=8)).isoformat(), now, "weekly")


def test_owner_sees_admin_and_portfolio_inbox_types():
    assert notification_visible_for_role("invite_accepted", "owner")
    assert notification_visible_for_role("owner_portfolio_alert", "owner")
    assert notification_visible_for_role("owner_weekly_digest", "owner")
    assert not notification_visible_for_role("points", "owner")
    assert not notification_visible_for_role("owner_portfolio_alert", "salesrep")
