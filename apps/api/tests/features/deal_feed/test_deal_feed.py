"""Deal Feed rules: scope cannot leak, Cred is a ledger, and the classifier cannot award it."""

import inspect
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.features.deal_feed.algorithms import (
    PUBLISHING_CRED,
    REPLY_CRED,
    audit_dealership_ids,
    cred_sum,
    cross_visibility_from_settings,
    deal_feed_is_lower_priority,
    deterministic_safety,
    digest_title,
    direct_title,
    favoritism_flags,
    finalize_verdict,
    image_signature_ok,
    can_remove_floor_item,
    floor_role_label,
    reply_allowed,
    job_title_from_onboarding,
    company_floor_notes,
    format_drop_text,
    industry_floor_notes,
    self_mark_blocked,
    is_self_reaction,
    people_search_needle,
    media_read_allowed,
    milestone_key,
    money_surface_forms,
    pending_milestones,
    plan_delivery,
    points_by_reason,
    recognition_key,
    recognition_points,
    resolve_feed_scope,
    scrub_text,
    sort_moderation_queue,
    streak_key,
    streak_ready,
    track_block_reason,
    upload_target_allowed,
    validate_media_set,
    FeedScope,
)
from app.features.deal_feed.safety import classify_text
from app.features.deal_feed.schemas import CreateDropBody, CreateReplyBody, ReactionBody, RecognitionBody
from app.features.deal_feed.service import DealFeedService
from app.models.profiles import Profile


def test_rep_scope_ignores_cross_floor_and_a_foreign_unit():
    home = uuid4()
    other = uuid4()
    scope = resolve_feed_scope(
        role="salesrep",
        home_org_id=home,
        active_org_id=other,
        child_dealership_ids=(home, other),
        cross_visibility=True,
    )
    assert scope.readable_ids == (home,)
    assert scope.write_id == home
    assert scope.cross_dealership is False
    admin = resolve_feed_scope(
        role="admin",
        home_org_id=home,
        active_org_id=other,
        child_dealership_ids=(other,),
        cross_visibility=True,
    )
    assert admin.readable_ids == (home,)
    assert admin.write_id == home


def test_owner_cross_floor_is_read_only_and_defaults_off():
    first = uuid4()
    second = uuid4()
    assert cross_visibility_from_settings(None) is False
    assert cross_visibility_from_settings({}) is False
    assert cross_visibility_from_settings({"cross_dealership_visibility": "true"}) is False
    assert cross_visibility_from_settings({"cross_dealership_visibility": True}) is True
    closed = resolve_feed_scope(
        role="owner",
        home_org_id=uuid4(),
        active_org_id=first,
        child_dealership_ids=(first, second),
        cross_visibility=False,
    )
    assert closed.write_id == first
    assert closed.readable_ids == (first,)
    opened = resolve_feed_scope(
        role="owner",
        home_org_id=uuid4(),
        active_org_id=first,
        child_dealership_ids=(first, second),
        cross_visibility=True,
    )
    assert opened.write_id == first
    assert opened.readable_ids == (first, second)
    assert opened.cross_dealership is True
    unselected = resolve_feed_scope(
        role="owner",
        home_org_id=uuid4(),
        active_org_id=None,
        child_dealership_ids=(first, second),
        cross_visibility=True,
    )
    assert unselected.write_id is None


def test_foreign_dealership_is_rejected_and_a_known_one_only_narrows():
    home = uuid4()
    other = uuid4()
    readable = (home, other)
    with pytest.raises(PermissionError):
        audit_dealership_ids(readable, uuid4())
    assert audit_dealership_ids(readable, None) == readable
    assert audit_dealership_ids(readable, home) == (home,)


def test_upload_and_read_follow_the_session_floor():
    home = uuid4()
    other = uuid4()
    writer = FeedScope((home,), home, False)
    reader = FeedScope((home, other), None, True)
    assert upload_target_allowed(writer, home) is True
    assert upload_target_allowed(writer, other) is False
    assert upload_target_allowed(reader, home) is False
    assert media_read_allowed(reader, other) is True
    assert media_read_allowed(writer, other) is False


def test_track_cannot_leave_the_floor_or_follow_yourself():
    floor = uuid4()
    actor = uuid4()
    assert track_block_reason(
        role="salesrep",
        actor_org=floor,
        target_org=uuid4(),
        write_id=floor,
        actor_id=actor,
        target_id=uuid4(),
    )
    assert track_block_reason(
        role="owner",
        actor_org=uuid4(),
        target_org=floor,
        write_id=None,
        actor_id=actor,
        target_id=uuid4(),
    )
    assert (
        track_block_reason(
            role="salesrep",
            actor_org=floor,
            target_org=floor,
            write_id=floor,
            actor_id=actor,
            target_id=uuid4(),
        )
        is None
    )
    assert track_block_reason(
        role="salesrep",
        actor_org=floor,
        target_org=floor,
        write_id=floor,
        actor_id=actor,
        target_id=actor,
    )


def test_write_schemas_do_not_accept_a_dealership_id():
    for model in (CreateDropBody, CreateReplyBody, ReactionBody, RecognitionBody):
        assert "dealership_id" not in model.model_fields
        assert "cred_points" not in model.model_fields
    with pytest.raises(ValidationError):
        CreateDropBody(
            raw_text="Closed a tough one",
            drop_type="win",
            dealership_id=str(uuid4()),
        )


def test_cred_is_a_sum_and_publishing_or_a_reply_awards_nothing():
    assert cred_sum([10, -3, 5]) == 12
    assert cred_sum([]) == 0
    assert PUBLISHING_CRED == 0
    assert REPLY_CRED == 0
    assert "cred_points" not in inspect.getsource(Profile)
    assert "func.sum" in inspect.getsource(
        __import__("app.features.deal_feed.repository", fromlist=["DealFeedRepository"]).DealFeedRepository.cred_total
    )


def test_recognition_points_and_milestones_are_idempotent_keys():
    assert recognition_points("closed_deal", {}) == 50
    assert recognition_points("tough_save", {}) == 25
    assert recognition_points("mentorship", {}) == 10
    assert recognition_points("closed_deal", {"manager_recognition_large": 40}) == 40
    assert points_by_reason({})["big_save"] == 50
    post_id = uuid4()
    awards = pending_milestones({"fire": 5, "clutch": 4, "learned": 5}, set(), {})
    assert awards == [("fire", 5), ("learned", 10)]
    again = pending_milestones({"fire": 9, "learned": 5}, {"fire", "learned"}, {})
    assert again == []
    assert milestone_key(post_id, "fire") == milestone_key(post_id, "fire")
    assert recognition_key(post_id).startswith("recognition:")


def test_self_reaction_is_rejected_and_a_single_day_is_not_a_streak():
    actor = uuid4()
    assert is_self_reaction(actor, actor) is True
    assert is_self_reaction(actor, uuid4()) is False
    monday = date(2026, 10, 5)
    assert streak_ready({monday}, monday) is False
    assert streak_ready({monday, date(2026, 10, 6), date(2026, 10, 7)}, date(2026, 10, 7)) is True
    assert streak_key(actor, monday) == streak_key(actor, date(2026, 10, 6))
    assert streak_key(actor, monday) != streak_key(actor, date(2026, 10, 12))


def test_favoritism_flags_concentration_and_ignores_a_short_window():
    giver = str(uuid4())
    a = str(uuid4())
    b = str(uuid4())
    c = str(uuid4())
    short = [(giver, a)] * 4
    assert favoritism_flags(short) == []
    concentrated = [(giver, a)] * 4 + [(giver, b), (giver, c)]
    flags = favoritism_flags(concentrated)
    assert len(flags) == 1
    assert flags[0]["given_by"] == giver
    assert flags[0]["share"] > 0.6
    fourth = str(uuid4())
    even = [(giver, person) for person in (a, b, c, fourth, a, b, c, fourth)]
    assert favoritism_flags(even) == []


def test_stage1_scrub_runs_before_text_is_stored_and_spares_unrelated_numbers():
    cleaned = scrub_text(
        "Email mike@store.com or (415) 555-1212 about Acme Motors at $42,500. About 500 cars.",
        company_names=["Acme Motors", "A"],
        deal_amount=Decimal("42500"),
    )
    assert "mike@store.com" not in cleaned
    assert "555-1212" not in cleaned
    assert "Acme Motors" not in cleaned
    assert "$42,500" not in cleaned
    assert "500 cars" in cleaned
    assert "[redacted]" in cleaned
    forms = money_surface_forms(Decimal("500"))
    assert "500" not in forms
    assert "$500" in forms


def test_classifier_json_cannot_approve_an_identifier_and_has_no_ledger_path():
    flagged = finalize_verdict(
        {
            "contains_possible_client_identifier": True,
            "tone_classification": "neutral",
            "recommended_status": "approved",
            "reason": "A name is still in there.",
        }
    )
    assert flagged["recommended_status"] == "flagged"
    assert deterministic_safety("you suck at this", "win")["recommended_status"] == "rejected"
    assert deterministic_safety("Held the desk on a trade-in objection.", "win")["recommended_status"] == "approved"
    source = Path(inspect.getfile(classify_text)).read_text(encoding="utf-8")
    for token in ("cred_ledger", "CredLedger", "insert_ledger", "FeedReaction", "FeedFollow"):
        assert token not in source


def test_drop_and_reply_paths_do_not_award_recognition_or_milestones():
    create_src = inspect.getsource(DealFeedService.create_drop)
    reply_src = inspect.getsource(DealFeedService.add_reply)
    assert "reaction_milestone" not in create_src
    assert 'source_type="recognition"' not in create_src
    assert "reaction_milestone" not in reply_src
    assert 'source_type="recognition"' not in reply_src
    assert "self_mark_blocked" in inspect.getsource(DealFeedService.add_reaction)
    assert "reaction_counts_publicly" in inspect.getsource(DealFeedService.add_reaction)


def test_media_rules_and_image_signatures():
    validate_media_set([{"type": "image"}, {"type": "image"}])
    with pytest.raises(ValueError):
        validate_media_set([{"type": "image"}] * 5)
    with pytest.raises(ValueError):
        validate_media_set([{"type": "image"}, {"type": "video", "duration_sec": 10}])
    with pytest.raises(ValueError):
        validate_media_set([{"type": "video", "duration_sec": 120}])
    validate_media_set([{"type": "video", "duration_sec": 90}])
    assert image_signature_ok(b"\xff\xd8\xff\x00") is True
    assert image_signature_ok(b"not an image") is False


def test_deal_feed_push_yields_to_revenue_nudges_and_the_daily_cap():
    assert deal_feed_is_lower_priority("recognition.received", "pre_call_prep") is True
    assert deal_feed_is_lower_priority("drop.published", "deal_risk") is True
    assert deal_feed_is_lower_priority("pre_call_prep", "recognition.received") is False
    quiet = plan_delivery("recognition.received", pushes_today=0, revenue_critical_pending=False)
    assert quiet.channel == "push"
    assert quiet.deferred is False
    capped = plan_delivery("drop.tagged", pushes_today=3, revenue_critical_pending=False)
    assert capped.channel == "in_app"
    assert capped.deferred is True
    nudged = plan_delivery("recognition.received", pushes_today=0, revenue_critical_pending=True)
    assert nudged.deferred is True
    digest = plan_delivery("drop.published", pushes_today=0, revenue_critical_pending=False)
    assert digest.channels == ("in_app",)
    assert digest.batch == "daily"
    review = plan_delivery("drop.flagged_needs_review", pushes_today=9, revenue_critical_pending=True)
    assert "email" in review.channels


def test_notification_titles_stay_on_the_floor_and_the_queue_is_oldest_first():
    titles = [
        digest_title("drop.published", 1, "Mike"),
        digest_title("drop.published", 3, "Mike"),
        digest_title("reply.on_your_drop", 2, "Mike"),
        direct_title("recognition.received", "Sam", "Tough Save"),
        direct_title("drop.flagged_needs_review", "Sam", ""),
        direct_title("drop.tagged", "Sam", ""),
    ]
    blob = " ".join(titles).lower()
    for banned in ("training", "module", "score", "performance review", "follow", "comment", "points"):
        assert banned not in blob
    assert "Track" in titles[1]
    assert "Cred" in titles[3]
    older = datetime(2026, 10, 1, tzinfo=timezone.utc).isoformat()
    newer = datetime(2026, 10, 4, tzinfo=timezone.utc).isoformat()
    ordered = sort_moderation_queue(
        [
            {"id": "b", "flagged_at": newer},
            {"id": "a", "flagged_at": older},
        ]
    )
    assert [item["id"] for item in ordered] == ["a", "b"]


def test_shape_and_industry_notes_stay_on_the_desk():
    actor = uuid4()
    other = uuid4()
    assert self_mark_blocked("fire", actor, actor) is True
    assert self_mark_blocked("save", actor, other) is False
    assert self_mark_blocked("save", actor, actor) is False
    shaped = format_drop_text("Held the trade. Closed the deal after a long desk.")
    assert "\n" in shaped or "🤝" in shaped
    notes = industry_floor_notes("Automobile")
    assert notes[0][0] == "The desk"
    company = company_floor_notes(
        description="A rooftop that sells trucks.",
        value_props=["We stay with the deal after the yes."],
        competitors=[{"name": "The store across the highway"}],
    )
    assert company[0][0] == "The store"
    assert any(item[0] == "Across the street" for item in company)
    shape_src = inspect.getsource(DealFeedService.shape_drop)
    assert "polish_drop_text" in shape_src
    assert "classify_text" in shape_src
    assert "cred_ledger" not in shape_src


def test_drop_media_lands_in_the_gcpdev_bucket_on_the_vm():
    from app.features.deal_feed.media import DEAL_FEED_GCS_BUCKET, resolve_media_store

    assert DEAL_FEED_GCS_BUCKET == "salesnest-dev-deal-feed"
    assert resolve_media_store("local", "", False) == ("local", "")
    assert resolve_media_store("local", "custom-bucket", True) == ("gcs", "custom-bucket")
    assert resolve_media_store("supabase", "", False) == ("supabase", "deal-feed")
    assert resolve_media_store("supabase", "", True) == ("gcs", DEAL_FEED_GCS_BUCKET)
    repo = Path(__file__).resolve().parents[5]
    backend = (repo / "infrastructure/gcpdev/us-east4/services/backend/main.tf").read_text()
    workflow = (repo / ".github/workflows/deploy-gcp.yml").read_text()
    assert 'salesnest-${var.environment}-deal-feed' in backend
    assert "roles/storage.objectAdmin" in backend
    assert "GCS_MEDIA_BUCKET" in backend
    assert DEAL_FEED_GCS_BUCKET in workflow
    assert "roles/storage.objectAdmin" in workflow


def test_reply_audience_is_enforced():
    assert reply_allowed("floor", is_author=False, role="salesrep", author_tracks_replier=False) is True
    assert reply_allowed("managers", is_author=False, role="salesrep", author_tracks_replier=True) is False
    assert reply_allowed("managers", is_author=False, role="admin", author_tracks_replier=False) is True
    assert reply_allowed("tracked", is_author=False, role="salesrep", author_tracks_replier=False) is False
    assert reply_allowed("tracked", is_author=False, role="salesrep", author_tracks_replier=True) is True
    assert reply_allowed("managers", is_author=True, role="salesrep", author_tracks_replier=False) is True
    reply_src = inspect.getsource(DealFeedService.add_reply)
    assert "reply_allowed" in reply_src


def test_floor_profile_uses_the_account_title_then_the_role():
    assert floor_role_label("salesrep", "Floor manager") == "Floor manager"
    assert floor_role_label("salesrep", "  ") == "Sales rep"
    assert floor_role_label("owner", None) == "Owner"
    assert floor_role_label("admin", None) == "Admin"
    assert job_title_from_onboarding({"job_title": "Closer"}) == "Closer"
    assert job_title_from_onboarding(None) is None
    present = inspect.getsource(DealFeedService._drop_out) + inspect.getsource(DealFeedService._reply_out)
    assert "author_role" in present
    assert "author_xp" in present
    assert "xp_by_user_ids" in inspect.getsource(DealFeedService._present_many)


def test_anyone_can_take_down_their_own_drop_and_staff_can_take_down_any():
    actor = uuid4()
    other = uuid4()
    assert can_remove_floor_item("salesrep", actor, actor) is True
    assert can_remove_floor_item("salesrep", actor, other) is False
    assert can_remove_floor_item("admin", actor, other) is True
    assert can_remove_floor_item("owner", actor, other) is True
    assert people_search_needle("  Mike%_ ") == "Mike"
    assert people_search_needle("") == ""
    delete_src = inspect.getsource(DealFeedService.delete_drop) + inspect.getsource(DealFeedService.delete_reply)
    assert "can_remove_floor_item" in delete_src
    search_src = inspect.getsource(DealFeedService.search_people)
    assert "people_search_needle" in search_src
    assert "readable_ids" in search_src
    list_src = inspect.getsource(DealFeedService.list_drops)
    assert 'view == "mine"' in list_src
    assert 'view == "reacted"' in list_src
    assert 'view == "saved"' in list_src


def test_rep_and_manager_both_see_floor_events():
    from app.features.client_compat.notification_feed import notification_visible_for_role

    assert notification_visible_for_role("recognition.received", "salesrep")
    assert notification_visible_for_role("drop.published", "admin")
    assert notification_visible_for_role("drop.flagged_needs_review", "admin")
    assert not notification_visible_for_role("drop.flagged_needs_review", "salesrep")
    assert not notification_visible_for_role("points", "admin")
