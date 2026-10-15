"""Role-based notification inbox filtering."""

from app.features.client_compat.notification_feed import (
    filter_notifications_for_profile,
    is_gamification_notification_type,
    notification_is_read,
    notification_visible_for_role,
    sort_and_filter,
)


def test_gamification_hidden_from_admin_inbox():
    assert is_gamification_notification_type("points")
    assert is_gamification_notification_type("streak")
    assert not notification_visible_for_role("points", "admin")
    assert not notification_visible_for_role("streak", "admin")
    assert not notification_visible_for_role("achievement", "admin")
    assert notification_visible_for_role("invite_accepted", "admin")
    assert notification_visible_for_role("coaching_alert", "admin")
    assert notification_visible_for_role("module_completed", "admin")


def test_gamification_visible_for_rep_inbox():
    assert notification_visible_for_role("points", "salesrep")
    assert notification_visible_for_role("streak_risk", "salesrep")
    assert notification_visible_for_role("achievement", "salesrep")
    assert notification_visible_for_role("module_completed_rep", "salesrep")
    assert notification_visible_for_role("certification_passed", "salesrep")
    assert notification_visible_for_role("certification_failed", "salesrep")
    assert notification_visible_for_role("manager_feedback", "salesrep")
    assert not notification_visible_for_role("coaching_alert", "salesrep")
    assert not notification_visible_for_role("team", "salesrep")
    assert not notification_visible_for_role("module_completed", "salesrep")


def test_rep_learning_notifications_hidden_from_admin():
    assert not notification_visible_for_role("module_completed_rep", "admin")
    assert not notification_visible_for_role("certification_passed", "admin")
    assert not notification_visible_for_role("certification_failed", "admin")
    assert not notification_visible_for_role("manager_feedback", "admin")
    assert not notification_visible_for_role("invite_received", "admin")
    assert not notification_visible_for_role("research", "admin")
    assert not notification_visible_for_role("persona_ready", "admin")


def test_dedupe_notifications_by_id():
    from app.features.client_compat.notification_feed import dedupe_notifications_by_id

    items = [
        {"id": "a", "type": "team"},
        {"id": "a", "type": "team"},
        {"id": "b", "type": "invite_accepted"},
    ]
    assert [i["id"] for i in dedupe_notifications_by_id(items)] == ["a", "b"]


def test_dedupe_notifications_by_content():
    from app.features.client_compat.notification_feed import dedupe_notifications_by_content

    items = [
        {
            "id": "call_insight_pending_sess1_1718710061",
            "type": "call_insight_pending",
            "title": "New call insight summary generated",
            "created_at": "2025-06-19T13:21:00+00:00",
        },
        {
            "id": "call_insight_pending_sess1",
            "type": "call_insight_pending",
            "title": "New call insight summary generated",
            "created_at": "2025-06-19T13:21:00+00:00",
        },
    ]
    assert len(dedupe_notifications_by_content(items)) == 1


def test_dedupe_pushed_items():
    from app.features.client_compat.notification_feed import dedupe_pushed_items

    pushed = [
        {"id": "a", "type": "x", "title": "Same", "created_at": "2025-06-19T13:21:00+00:00"},
        {"id": "b", "type": "x", "title": "Same", "created_at": "2025-06-19T13:21:00+00:00"},
        {"id": "c", "type": "y", "title": "Other", "created_at": "2025-06-18T14:48:00+00:00"},
    ]
    assert [p["id"] for p in dedupe_pushed_items(pushed)] == ["a", "c"]


def test_dedupe_pushed_items_keeps_newest_weekly_snapshot():
    from app.features.client_compat.notification_feed import dedupe_pushed_items

    pushed = [
        {
            "id": "rep_stalled_2026-W30",
            "type": "rep_stalled",
            "title": "2 reps",
            "created_at": "2026-07-21T19:20:00+00:00",
        },
        {
            "id": "tm_a_w30",
            "type": "team_milestone",
            "title": "100%",
            "created_at": "2026-07-21T19:20:00+00:00",
            "metadata": {"module_id": "a"},
        },
        {
            "id": "score_1",
            "type": "call_score_ready",
            "title": "Scored 23",
            "created_at": "2026-07-22T10:00:00+00:00",
        },
        {
            "id": "rep_stalled_2026-W31",
            "type": "rep_stalled",
            "title": "1 rep",
            "created_at": "2026-07-28T19:36:00+00:00",
        },
        {
            "id": "tm_b_w31",
            "type": "team_milestone",
            "title": "60%",
            "created_at": "2026-07-28T19:36:00+00:00",
            "metadata": {"module_id": "b"},
        },
        {
            "id": "tm_a_w31",
            "type": "team_milestone",
            "title": "100%",
            "created_at": "2026-07-28T19:36:00+00:00",
            "metadata": {"module_id": "a"},
        },
    ]
    assert [p["id"] for p in dedupe_pushed_items(pushed)] == [
        "score_1",
        "rep_stalled_2026-W31",
        "tm_b_w31",
        "tm_a_w31",
    ]


def test_filter_notifications_for_profile():
    items = [
        {"id": "1", "type": "points", "title": "+10 XP"},
        {"id": "2", "type": "invite_accepted", "title": "Joined"},
        {"id": "3", "type": "streak", "title": "Streak"},
    ]

    class Profile:
        role = "admin"

    filtered = filter_notifications_for_profile(items, Profile())
    assert [i["id"] for i in filtered] == ["2"]


def test_legacy_invite_aggregate_is_skipped():
    from app.features.client_compat.notification_feed import (
        dedupe_notifications,
        should_skip_notification,
    )

    assert should_skip_notification(
        {"id": "team_invites_pending_summary", "title": "1 pending team invitation"}
    )
    items = [
        {
            "id": "team_invites_pending_summary",
            "type": "team",
            "title": "1 pending team invitation",
        },
        {
            "id": "team_invite_abc",
            "type": "team",
            "title": "Invite pending: rep@example.com",
            "created_at": "2025-06-19T13:21:00+00:00",
        },
    ]
    assert [i["id"] for i in dedupe_notifications(items)] == ["team_invite_abc"]


def test_sent_invite_notification_uses_stable_id():
    from datetime import datetime, timezone
    from uuid import uuid4

    from app.features.client_compat.notification_feed import (
        _invite_notification_id,
        _serialize_sent_invite_notification,
    )

    inv_id = uuid4()
    now = datetime.now(timezone.utc)

    class Invite:
        id = inv_id
        email = "rep@example.com"
        role = "salesrep"
        status = "pending"
        created_at = now
        accepted_at = None
        expires_at = now

    pending = _serialize_sent_invite_notification(Invite(), read_ids=set(), now=now)
    assert pending["id"] == _invite_notification_id(inv_id)
    assert pending["type"] == "team"
    assert "Invite pending" in pending["title"]

    Invite.status = "accepted"
    Invite.accepted_at = now
    accepted = _serialize_sent_invite_notification(Invite(), read_ids=set(), now=now)
    assert accepted["id"] == pending["id"]
    assert accepted["type"] == "invite_accepted"


def test_notification_is_read_ignores_string_false():
    assert notification_is_read({"is_read": False}) is False
    assert notification_is_read({"is_read": "false"}) is False
    assert notification_is_read({"is_read": "true"}) is True
    assert notification_is_read({"is_read": True}) is True
    assert notification_is_read({}) is False


def test_unread_tab_keeps_boolean_unread_items():
    items = [
        {"type": "system", "is_read": False, "created_at": "2026-01-02", "title": "new"},
        {"type": "system", "is_read": True, "created_at": "2026-01-01", "title": "old"},
        {"type": "system", "is_read": "false", "created_at": "2026-01-03", "title": "str-false"},
    ]
    unread = sort_and_filter(items, "unread")
    read = sort_and_filter(items, "read")
    assert [n["title"] for n in unread] == ["str-false", "new"]
    assert [n["title"] for n in read] == ["old"]
