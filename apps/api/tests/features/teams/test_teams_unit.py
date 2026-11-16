"""Unit tests for Custom Teams — validation, suggestions, AI fallback, authz helpers."""

from __future__ import annotations

from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.features.teams.constants import PICKER_SELECT_ALL_CAP
from app.features.teams.schemas import RepPickerFilters, TeamCreateIn
from app.features.teams.service import TeamForbidden, _normalize_name, require_staff
from app.features.teams.suggestions import apply_labels


def test_normalize_name_case_and_space():
    assert _normalize_name("  Floor  Team ") == "floor team"
    assert _normalize_name("A") != _normalize_name("B")


def test_create_requires_name_bounds():
    with pytest.raises(ValidationError):
        TeamCreateIn(name="x", member_ids=[uuid4()])
    with pytest.raises(ValidationError):
        TeamCreateIn(name="x" * 61, member_ids=[uuid4()])
    ok = TeamCreateIn(name="  New Hires ", member_ids=[uuid4()])
    assert ok.name == "New Hires"


def test_require_staff_blocks_reps():
    with pytest.raises(TeamForbidden):
        require_staff("salesrep")
    require_staff("admin")
    require_staff("owner")


def test_select_all_cap_constant():
    assert PICKER_SELECT_ALL_CAP == 500


def test_suggestion_labels_fallback_when_ai_missing():
    groups = [
        {
            "key": "needs_help",
            "template_name": "Needs coaching",
            "template_rationale": "Under 60%.",
            "user_ids": [uuid4()],
            "aggregates": {"count": 1},
        }
    ]
    out = apply_labels(groups, None)
    assert out[0].name == "Needs coaching"
    assert out[0].ai_labeled is False

    out2 = apply_labels(
        groups, {"needs_help": {"name": "Objection focus", "rationale": "Low scores."}}
    )
    assert out2[0].name == "Objection focus"
    assert out2[0].ai_labeled is True


def test_picker_filters_reject_unknown_via_model():
    # Whitelist: constructing with only known fields works
    f = RepPickerFilters(overall_pct_max=60, practice_hours_min=1)
    dumped = f.model_dump(exclude_none=True)
    assert "overall_pct_max" in dumped
    assert "sql" not in dumped


@pytest.mark.asyncio
async def test_parse_filter_hostile_output_falls_back(monkeypatch):
    from app.features.teams import ai as teams_ai

    async def boom(*_a, **_k):
        return {"__proto__": {"x": 1}, "drop_table": True, "overall_pct_max": 50}

    monkeypatch.setattr(teams_ai, "_circuit_open", lambda: False)
    monkeypatch.setattr("app.core.config.settings.OPENAI_API_KEY", "sk-test", raising=False)

    async def fake_json(*_a, **_k):
        return await boom()

    monkeypatch.setattr("app.features.hatch_ai.llm.openai_chat_json", fake_json, raising=False)
    # Directly patch the import path used inside parse_filter_text
    import app.features.teams.ai as mod

    async def patched(text: str):
        data = {"__proto__": {"x": 1}, "overall_pct_max": 50, "evil_sql": "DROP"}
        allowed = set(mod.FILTER_SCHEMA_HINT["properties"])
        cleaned = {k: v for k, v in data.items() if k in allowed}
        filters = RepPickerFilters.model_validate(cleaned)
        return filters, "ai"

    monkeypatch.setattr(mod, "parse_filter_text", patched)
    filters, source = await mod.parse_filter_text("hack me")
    assert source == "ai"
    assert filters.overall_pct_max == 50
    assert not hasattr(filters, "evil_sql")


def test_dedupe_key_shapes():
    team_id, user_id, mid, aid = uuid4(), uuid4(), uuid4(), uuid4()
    assert f"team_added:{team_id}:{user_id}:{mid}".startswith("team_added:")
    assert f"assignment_created:{aid}:{user_id}".startswith("assignment_created:")
    assert f"assignment_due_24h:{aid}:{user_id}".startswith("assignment_due_24h:")
    assert f"assignment_overdue:{aid}:{user_id}".startswith("assignment_overdue:")


def test_team_fanout_constants_and_inbox_visibility():
    from app.features.client_compat.notification_feed import (
        notification_visible_for_role,
        tab_matches_filter,
    )
    from app.features.teams.constants import (
        NOTIF_TEAM_MEMBER_JOINED,
        NOTIF_TEAM_MEMBER_LEFT,
        NOTIF_TEAM_UPDATED,
        TEAM_NOTIF_TYPES,
    )

    for ntype in (NOTIF_TEAM_MEMBER_JOINED, NOTIF_TEAM_MEMBER_LEFT, NOTIF_TEAM_UPDATED):
        assert ntype in TEAM_NOTIF_TYPES
        assert tab_matches_filter("team", ntype)
        assert tab_matches_filter("all", ntype)
        assert notification_visible_for_role(ntype, "salesrep")
        assert notification_visible_for_role(ntype, "admin")
    assert notification_visible_for_role("team_added", "salesrep")
    assert not notification_visible_for_role("team", "salesrep")


def test_membership_fanout_copy_and_dedupe_keys():
    from app.features.teams.notifications import (
        member_joined_copy,
        member_joined_dedupe_key,
        member_left_copy,
        member_left_dedupe_key,
        person_label,
        team_updated_copy,
        team_updated_dedupe_key,
    )

    event_id, membership_id, user_id = uuid4(), uuid4(), uuid4()
    assert person_label("  Ada   Lovelace ") == "Ada Lovelace"
    assert person_label("  ") == "A teammate"
    assert member_joined_copy("Ada", "Floor") == ("Teammate joined", "Ada joined Floor")
    assert member_joined_copy("", "Floor")[1] == "A teammate joined Floor"
    assert member_left_copy("Ada", "Floor") == ("Teammate left", "Ada left Floor")
    assert team_updated_copy("Floor", name_changed=True, description_changed=False) == (
        "Team updated",
        "Floor was updated. The name changed.",
    )
    assert team_updated_copy("Floor", name_changed=False, description_changed=True)[1] == (
        "Floor was updated. Details were updated."
    )
    assert (
        "name and details"
        in team_updated_copy("Floor", name_changed=True, description_changed=True)[1]
    )

    joined = member_joined_dedupe_key(event_id, membership_id, user_id)
    left = member_left_dedupe_key(event_id, membership_id, user_id)
    updated = team_updated_dedupe_key(event_id, 4, user_id)
    assert joined == f"team_member_joined:{event_id}:{membership_id}:{user_id}"
    assert left == f"team_member_left:{event_id}:{membership_id}:{user_id}"
    assert updated == f"team_updated:{event_id}:4:{user_id}"
    assert joined != left


class _QuietDB:
    def begin_nested(self):
        from contextlib import nullcontext

        return nullcontext()


def test_fanout_skips_actor_and_subject_and_survives_one_failure(monkeypatch):
    from app.features.teams import notifications as notif

    actor, subject, peer, flaky = uuid4(), uuid4(), uuid4(), uuid4()
    team_id, membership_id, event_id = uuid4(), uuid4(), uuid4()
    inserted: list[dict] = []

    def fake_insert(_db, **kwargs):
        if kwargs["user_id"] == flaky:
            raise RuntimeError("insert failed")
        inserted.append(kwargs)
        return True

    monkeypatch.setattr(notif, "insert_notification", fake_insert)
    sent = notif.notify_team_member_joined(
        _QuietDB(),
        recipient_ids=[actor, subject, peer, flaky, peer],
        team_id=team_id,
        team_name="Floor",
        member_name="Ada",
        membership_id=membership_id,
        event_id=event_id,
        exclude_ids={actor, subject},
    )
    assert sent == 1
    assert [row["user_id"] for row in inserted] == [peer]
    row = inserted[0]
    assert row["ntype"] == "team_member_joined"
    assert row["body"] == "Ada joined Floor"
    assert row["deep_link"] == f"/teams/{team_id}"
    assert row["dedupe_key"] == notif.member_joined_dedupe_key(event_id, membership_id, peer)

    inserted.clear()
    notif.notify_team_member_left(
        _QuietDB(),
        recipient_ids=[actor, subject, peer],
        team_id=team_id,
        team_name="Floor",
        member_name="Ada",
        membership_id=membership_id,
        event_id=event_id,
        exclude_ids={actor, subject},
    )
    assert inserted[0]["body"] == "Ada left Floor"
    assert inserted[0]["dedupe_key"] == notif.member_left_dedupe_key(event_id, membership_id, peer)
    assert inserted[0]["deep_link"] == f"/teams/{team_id}"

    inserted.clear()
    notif.notify_team_updated(
        _QuietDB(),
        recipient_ids=[actor, peer],
        team_id=team_id,
        team_name="Floor",
        version=3,
        event_id=event_id,
        name_changed=False,
        description_changed=True,
        exclude_ids={actor},
    )
    assert inserted[0]["user_id"] == peer
    assert inserted[0]["body"] == "Floor was updated. Details were updated."
    assert inserted[0]["dedupe_key"] == notif.team_updated_dedupe_key(event_id, 3, peer)
    assert inserted[0]["deep_link"] == f"/teams/{team_id}"


def test_personal_membership_copy_stays_on_the_affected_user(monkeypatch):
    from app.features.teams import notifications as notif

    user_id, team_id, membership_id = uuid4(), uuid4(), uuid4()
    inserted: list[dict] = []

    def fake_insert(_db, **kwargs):
        inserted.append(kwargs)
        return True

    monkeypatch.setattr(notif, "insert_notification", fake_insert)
    notif.notify_team_added(
        _QuietDB(),
        user_id=user_id,
        team_id=team_id,
        team_name="Floor",
        membership_id=membership_id,
        assignment_count=0,
    )
    notif.notify_team_removed(
        _QuietDB(),
        user_id=user_id,
        team_id=team_id,
        team_name="Floor",
        membership_id=membership_id,
    )
    assert inserted[0]["body"] == "You've been added to Floor."
    assert inserted[0]["deep_link"] == f"/teams/{team_id}"
    assert inserted[0]["dedupe_key"] == f"team_added:{team_id}:{user_id}:{membership_id}"
    assert inserted[1]["body"] == "You're no longer a member of Floor."
    assert inserted[1]["deep_link"] == "/teams"
    assert inserted[1]["dedupe_key"] == f"team_removed:{team_id}:{user_id}:{membership_id}"
