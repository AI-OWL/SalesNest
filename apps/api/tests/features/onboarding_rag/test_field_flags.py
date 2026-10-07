"""Phase 3: post-launch flag-outdated flow, admin notification, org field health."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.features.onboarding_rag import company_information_service as svc
from app.features.onboarding_rag import conflict_store, field_flags_store
from app.features.onboarding_rag.schemas import FlagOutdatedRequest, ResolveFlagsRequest

NOW = datetime(2026, 10, 6, tzinfo=timezone.utc)
KEY = "products.pricing_model"


class FlagEnv:
    """In-memory stand-in for field_flags_store, scoped by org like the SQL."""

    def __init__(self):
        self.flags = []
        self.meta_flagged = {}
        self.meta_confirmed = []
        self.notified = []

    def insert(
        self,
        db,
        *,
        organization_id,
        field_key,
        user_id,
        reason,
        suggested_correction,
        origin,
        scenario_id,
    ):
        for f in self.flags:
            if (f["organization_id"], f["field_key"], f["flagged_by"], f["status"]) == (
                organization_id,
                field_key,
                user_id,
                "open",
            ):
                return None
        row = {
            "id": f"f{len(self.flags) + 1}",
            "organization_id": organization_id,
            "field_key": field_key,
            "flagged_by": user_id,
            "flagged_by_name": "Rita Rep",
            "reason": reason,
            "suggested_correction": suggested_correction,
            "origin": origin,
            "scenario_id": scenario_id,
            "status": "open",
            "created_at": NOW,
        }
        self.flags.append(row)
        return row["id"]

    def open_for_user(self, db, org, key, uid):
        return next(
            (
                f
                for f in self.flags
                if (f["organization_id"], f["field_key"], f["flagged_by"], f["status"])
                == (org, key, uid, "open")
            ),
            None,
        )

    def get(self, db, org, flag_id):
        return next(
            (f for f in self.flags if f["id"] == flag_id and f["organization_id"] == org), None
        )

    def count_open(self, db, org, key):
        return sum(
            1
            for f in self.flags
            if (f["organization_id"], f["field_key"], f["status"]) == (org, key, "open")
        )

    def close(self, db, org, key, *, status, user_id, note):
        n = 0
        for f in self.flags:
            if (f["organization_id"], f["field_key"], f["status"]) == (org, key, "open"):
                f.update(status=status, resolution_note=note, resolved_at=NOW)
                n += 1
        return n


@pytest.fixture
def env(monkeypatch):
    e = FlagEnv()
    monkeypatch.setattr(field_flags_store, "lock_field_flags", lambda *a: None)
    monkeypatch.setattr(field_flags_store, "insert_open_flag", e.insert)
    monkeypatch.setattr(field_flags_store, "open_flag_for_user", e.open_for_user)
    monkeypatch.setattr(field_flags_store, "get_flag", e.get)
    monkeypatch.setattr(field_flags_store, "count_open_flags", e.count_open)
    monkeypatch.setattr(field_flags_store, "close_open_flags", e.close)
    monkeypatch.setattr(
        field_flags_store,
        "mirror_flag_on_meta",
        lambda db, org, key, uid: e.meta_flagged.setdefault((org, key), uid),
    )
    monkeypatch.setattr(
        field_flags_store,
        "mark_meta_admin_confirmed",
        lambda db, org, key: e.meta_confirmed.append((org, key)),
    )
    monkeypatch.setattr(
        svc,
        "_notify_admins_of_flag",
        lambda db, org, uid, key, name: e.notified.append((org, uid, key, name)) or 1,
    )
    return e


def _flag(reason="We dropped the $99 plan", **kw):
    return FlagOutdatedRequest(reason=reason, **kw)


def test_first_flag_notifies_admins_and_mirrors_on_meta(env):
    out = svc.flag_field_outdated(
        None,
        "org-1",
        "rep-1",
        "Rita Rep",
        KEY,
        _flag(origin="practice_feedback", scenario_id="sc-1"),
    )
    assert out.created is True and out.admins_notified is True
    assert out.flag.status == "open" and out.flag.origin == "practice_feedback"
    assert out.flag.field_label == "Pricing"
    assert env.notified == [("org-1", "rep-1", KEY, "Rita Rep")]
    assert env.meta_flagged == {("org-1", KEY): "rep-1"}


def test_repeat_flag_by_same_person_is_idempotent(env):
    svc.flag_field_outdated(None, "org-1", "rep-1", "Rita", KEY, _flag())
    again = svc.flag_field_outdated(None, "org-1", "rep-1", "Rita", KEY, _flag("still wrong"))
    assert again.created is False and again.admins_notified is False
    assert len(env.flags) == 1 and len(env.notified) == 1


def test_second_person_joins_the_open_flag_without_renotifying(env):
    svc.flag_field_outdated(None, "org-1", "rep-1", "Rita", KEY, _flag())
    second = svc.flag_field_outdated(
        None, "org-1", "rep-2", "Sam", KEY, _flag("Saw it on a call too")
    )
    assert second.created is True and second.admins_notified is False
    assert len(env.notified) == 1


def test_flag_never_touches_the_field_value(env, monkeypatch):
    monkeypatch.setattr(
        conflict_store, "apply_resolution_to_map", lambda *a, **k: pytest.fail("value write")
    )
    monkeypatch.setattr(svc, "record_human_value", lambda *a, **k: pytest.fail("value write"))
    svc.flag_field_outdated(
        None, "org-1", "rep-1", "Rita", KEY, _flag(suggested_correction="$109/mo")
    )


def test_unknown_field_is_rejected_before_any_write(env):
    with pytest.raises(svc.NotFound):
        svc.flag_field_outdated(None, "org-1", "rep-1", "Rita", "products.nope", _flag())
    assert env.flags == []


def test_flags_are_scoped_to_the_callers_org(env):
    svc.flag_field_outdated(None, "org-1", "rep-1", "Rita", KEY, _flag())
    out = svc.flag_field_outdated(None, "org-2", "rep-1", "Rita", KEY, _flag())
    assert out.created is True and out.admins_notified is True
    assert env.count_open(None, "org-1", KEY) == 1 and env.count_open(None, "org-2", KEY) == 1


def test_resolve_closes_open_flags_and_marks_field_current(env):
    svc.flag_field_outdated(None, "org-1", "rep-1", "Rita", KEY, _flag())
    svc.flag_field_outdated(None, "org-1", "rep-2", "Sam", KEY, _flag())
    out = svc.resolve_field_flags(
        None, "org-1", "admin-1", KEY, ResolveFlagsRequest(resolution="corrected", note=" updated ")
    )
    assert out.closed_flags == 2
    assert env.meta_confirmed == [("org-1", KEY)]
    assert {f["status"] for f in env.flags} == {"corrected"}
    assert env.flags[0]["resolution_note"] == "updated"


def test_resolve_with_nothing_open_changes_nothing(env):
    out = svc.resolve_field_flags(
        None, "org-1", "admin-1", KEY, ResolveFlagsRequest(resolution="confirmed_current")
    )
    assert out.closed_flags == 0 and env.meta_confirmed == []


@pytest.mark.parametrize(
    "body",
    [
        {"reason": "   "},
        {"reason": ""},
        {"reason": "x" * 1001},
        {"reason": "ok", "origin": "email"},
    ],
)
def test_flag_request_validation(body):
    with pytest.raises(ValidationError):
        FlagOutdatedRequest(**body)


def test_flag_request_strips_text():
    req = FlagOutdatedRequest(reason="  wrong price ", suggested_correction="   ")
    assert req.reason == "wrong price" and req.suggested_correction is None


# ---------------------------------------------------------------------------
# Org field health
# ---------------------------------------------------------------------------
def test_open_flag_overrides_computed_freshness(monkeypatch):
    rows = [
        {
            "field_key": KEY,
            "freshness_topic": "pricing",
            "source_document_date": NOW - timedelta(days=10),
            "confidence_score": 0.9,
            "value_source": "extraction",
            "flagged_outdated_at": None,
            "open_flags": 1,
            "latest_reason": "price changed",
            "first_flagged_at": NOW,
        },
        {
            "field_key": "company_setup.organization_name",
            "freshness_topic": "company",
            "source_document_date": NOW - timedelta(days=10),
            "confidence_score": 0.8,
            "value_source": "extraction",
            "flagged_outdated_at": None,
            "open_flags": 0,
            "latest_reason": None,
            "first_flagged_at": None,
        },
        {
            "field_key": "sales_process.sales_motion",
            "freshness_topic": "sales_process",
            "source_document_date": None,
            "confidence_score": 0.7,
            "value_source": "admin_entry",
            "flagged_outdated_at": None,
            "open_flags": 0,
            "latest_reason": None,
            "first_flagged_at": None,
        },
    ]
    monkeypatch.setattr(field_flags_store, "org_field_meta", lambda db, org: rows)
    monkeypatch.setattr(
        field_flags_store,
        "open_flags_without_meta",
        lambda db, org: [
            {
                "field_key": "icp.common_objections",
                "open_flags": 2,
                "latest_reason": "new objection",
            }
        ],
    )
    monkeypatch.setattr(
        conflict_store,
        "list_org_conflicts",
        lambda db, org: [
            {"id": "c", "field_key": KEY, "status": "deferred", "candidates": []},
        ],
    )
    out = svc.org_company_health(None, "org-1", now=NOW)
    assert out.fields[KEY].freshness == "manually_flagged"
    assert out.fields[KEY].open_flags == 1 and out.fields[KEY].latest_flag_reason == "price changed"
    assert out.fields["company_setup.organization_name"].freshness == "fresh"
    assert out.fields["sales_process.sales_motion"].freshness == "unknown_age"
    assert out.fields["icp.common_objections"].freshness == "manually_flagged"
    assert out.fields_evaluated == 3
    assert out.freshness_pct == 33
    assert out.confidence_avg == 80
    assert out.deferred_conflicts == 1 and out.unresolved_conflicts == 0


def test_empty_org_health_reports_none_not_zero(monkeypatch):
    monkeypatch.setattr(field_flags_store, "org_field_meta", lambda db, org: [])
    monkeypatch.setattr(field_flags_store, "open_flags_without_meta", lambda db, org: [])
    monkeypatch.setattr(conflict_store, "list_org_conflicts", lambda db, org: [])
    out = svc.org_company_health(None, "org-1", now=NOW)
    assert out.freshness_pct is None and out.confidence_avg is None and out.fields == {}


# ---------------------------------------------------------------------------
# Notification event reuses the drop.flagged_needs_review pattern
# ---------------------------------------------------------------------------
def test_event_copy_and_delivery_plan():
    from app.features.deal_feed.algorithms import direct_body, direct_title, plan_delivery

    assert (
        direct_title("company_info.field_flagged", "Rita", "Pricing")
        == "Rita flagged “Pricing” as outdated"
    )
    assert "Nothing has changed yet" in direct_body("company_info.field_flagged")
    plan = plan_delivery(
        "company_info.field_flagged", pushes_today=0, revenue_critical_pending=False
    )
    assert plan.channels == ("in_app", "email") and plan.batch == "immediate"
    drop = plan_delivery(
        "drop.flagged_needs_review", pushes_today=0, revenue_critical_pending=False
    )
    assert plan == drop


@pytest.mark.parametrize("role,visible", [("admin", True), ("owner", True), ("salesrep", False)])
def test_flag_notification_is_admin_only(role, visible):
    from app.features.client_compat.notification_feed import notification_visible_for_role

    assert notification_visible_for_role("company_info.field_flagged", role) is visible


def _profile(pid="p1"):
    return SimpleNamespace(id=pid, onboarding_data={})


def test_notifier_stores_custom_action_label_and_keeps_flock_default():
    import uuid

    from app.features.client_compat.notification_feed import INBOX_KEY
    from app.features.deal_feed.notifications import FeedNotifier
    from app.models.profiles import Profile

    admin = Profile(id=uuid.uuid4(), onboarding_data={})
    FeedNotifier().deliver(
        admin,
        "company_info.field_flagged",
        actor_name="Rita",
        reason_label="Pricing",
        action_url="/companydna?flagged=products.pricing_model",
        action_label="Review field",
    )
    item = admin.onboarding_data[INBOX_KEY]["pushed_items"][-1]
    assert item["action_label"] == "Review field"
    assert item["action_url"] == "/companydna?flagged=products.pricing_model"
    assert item["title"] == "Rita flagged “Pricing” as outdated"

    rep = Profile(id=uuid.uuid4(), onboarding_data={})
    FeedNotifier().deliver(rep, "drop.rejected", actor_name="A teammate", action_url="/flock/1")
    assert rep.onboarding_data[INBOX_KEY]["pushed_items"][-1]["action_label"] == "Open Flock"


def test_notify_admins_uses_moderation_recipients_and_skips_flagger(monkeypatch):
    import uuid

    from app.features.deal_feed import repository as repo_mod
    from app.features.deal_feed.notifications import FeedNotifier

    org = str(uuid.uuid4())
    admin, flagger = _profile("admin"), _profile("rep")
    monkeypatch.setattr(
        repo_mod.DealFeedRepository, "staff_profiles", lambda self, dealership_id: [admin, flagger]
    )
    sent = []
    monkeypatch.setattr(
        FeedNotifier,
        "deliver",
        lambda self, person, event, **kw: sent.append((person.id, event, kw)),
    )
    n = svc._notify_admins_of_flag(object(), org, "rep", KEY, "Rita Rep")
    assert n == 1
    assert sent[0][0] == "admin" and sent[0][1] == "company_info.field_flagged"
    assert sent[0][2]["actor_name"] == "Rita" and sent[0][2]["reason_label"] == "Pricing"


# ---------------------------------------------------------------------------
# Route guards: reps can flag; only admins see health and resolve
# ---------------------------------------------------------------------------
def _auth(role):
    return SimpleNamespace(role=role, org_id="org-1", user_id="u1")


async def test_field_route_guards():
    from fastapi import HTTPException

    from app.features.auth import get_auth_context
    from app.features.onboarding_rag.company_information_routes import router

    deps = {
        (route.path, tuple(sorted(route.methods))): route.dependant.dependencies[0].call
        for route in router.routes
        if route.path.startswith("/fields")
    }
    assert deps[("/fields/{field_key}/flag-outdated", ("POST",))] is get_auth_context
    assert deps[("/fields", ("GET",))] is get_auth_context
    for key in [
        ("/fields/health", ("GET",)),
        ("/fields/flags", ("GET",)),
        ("/fields/{field_key}/flags/resolve", ("POST",)),
    ]:
        guard = deps[key]
        with pytest.raises(HTTPException) as denied:
            await guard(auth=_auth("salesrep"))
        assert denied.value.status_code == 403


def test_field_catalog_lists_every_registry_field_with_a_label():
    from app.features.onboarding_rag.field_registry import FIELD_SPECS

    out = svc.field_catalog().fields
    assert [f.field_key for f in out] == [s.key for s in FIELD_SPECS]
    assert all(f.field_label and f.topic for f in out)
    by_key = {f.field_key: f for f in out}
    assert by_key["icp.common_objections"].field_label
