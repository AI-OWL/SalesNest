"""Open House Practice rules that must hold without a database."""

import asyncio
import inspect
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.features.open_house.briefing import compose_brief, draft_problems, template_brief
from app.features.open_house.catalog import ARCHETYPES, CANONICAL_FIELDS, DECLINE_ARCHETYPES
from app.features.open_house.consent import consent_allows_enrollment
from app.features.open_house.errors import OpenHouseError
from app.features.open_house.facts import present_fields
from app.features.open_house.feed import parse_feed_payload
from app.features.open_house.repository import OpenHouseRepository
from app.features.open_house.scenarios import build_scenario, require_archetype
from app.features.open_house.schemas import CreateListingBody, FactBody
from app.features.open_house.scoring import (
    SCORING_ADDENDUM,
    apply_process_rules,
    boundary_score,
    score_transcript,
    scoring_prompt,
)
from app.features.open_house.service import OpenHouseService
from app.features.open_house.verification import (
    StatusDecision,
    VerificationResult,
    admin_override_decision,
    apply_status,
    assert_live_allowed,
    decide_from_snapshot,
    due_for_recheck,
    prep_nudge_due,
    resolve_practice_mode,
    staleness_effects,
)
from app.features.open_house.voice_prompt import locked_visitor_backstory, visitor_instructions
from app.features.provenance.eligibility import verification_is_current
from app.features.provenance.grounding import NOT_VERIFIED, claim_problems, protected_trait_problems


def _fact(group, key, value, source="mls_feed", visibility="brief_visible"):
    return SimpleNamespace(
        field_group=group,
        field_key=key,
        field_value=value,
        source=source,
        visibility=visibility,
        verified_at=None,
    )


def test_unverifiable_feed_blocks_live_practice():
    decision = decide_from_snapshot(None)
    assert decision.eligible is False
    assert decision.status == "unknown"
    assert decision.open_house_authorized is False
    assert decision.verification_source == "mls_feed"
    unavailable = decide_from_snapshot(
        SimpleNamespace(status="unavailable", open_house_authorized=True, raw={})
    )
    assert unavailable.eligible is False
    assert unavailable.status == "unknown"


def test_active_without_authorization_is_not_live():
    decision = decide_from_snapshot(
        SimpleNamespace(
            status="active", open_house_authorized=False, raw={"status": "active"}, facts=[]
        )
    )
    assert decision.eligible is False
    assert decision.reason == "open_house_not_authorized"
    mode, label = resolve_practice_mode("live_open_house", _result(decision))
    assert mode == "historical_practice"
    assert label and "Historical practice" in label


def test_live_mode_requires_this_call_to_be_eligible():
    blocked = VerificationResult(
        False, "status_unverifiable", "check MLS", "unknown", False, datetime.now(timezone.utc)
    )
    with pytest.raises(OpenHouseError):
        assert_live_allowed(blocked)
    mode, label = resolve_practice_mode("live_open_house", blocked)
    assert mode == "historical_practice"
    assert label
    allowed = VerificationResult(True, "eligible", None, "active", True, datetime.now(timezone.utc))
    assert resolve_practice_mode("live_open_house", allowed) == ("live_open_house", None)


def test_manual_input_cannot_assign_listing_status():
    listing = SimpleNamespace()
    decision = StatusDecision(
        status="active",
        open_house_authorized=True,
        verification_source="agent_upload",
        raw=None,
        eligible=True,
        reason="nope",
        action_required=None,
        verified_at=datetime.now(timezone.utc),
    )
    with pytest.raises(OpenHouseError):
        apply_status(listing, decision, actor_id=uuid4(), reason="pasted from a PDF")
    with pytest.raises(OpenHouseError):
        admin_override_decision(
            actor_id=None, reason="", status="active", open_house_authorized=True
        )
    with pytest.raises(ValidationError):
        CreateListingBody.model_validate(
            {"address": "1 Main", "status": "active", "open_house_authorized": True}
        )
    with pytest.raises(ValidationError):
        FactBody.model_validate(
            {
                "field_group": "property",
                "field_key": "roof_age",
                "field_value": "12",
                "source": "agent_note",
                "status": "active",
            }
        )


def test_status_guard_is_in_the_migration():
    sql = Path(__file__).resolve().parents[3].joinpath("migrations/open_house.sql").read_text()
    assert "verification_source IN ('mls_feed', 'manual_admin_override')" in sql
    assert "manual_admin_override requires override_actor_id" in sql
    assert "ADD COLUMN IF NOT EXISTS listing_id" in sql


def test_one_verify_function_covers_every_checkpoint():
    source = inspect.getsource(OpenHouseService)
    assert source.count("async def verify_listing_status") == 1
    for checkpoint in ("upload", "before_session", "before_event_ready_brief", "scheduled_recheck"):
        assert f'checkpoint="{checkpoint}"' in source
    body = inspect.getsource(OpenHouseService.verify_listing_status)
    assert "self.feed.fetch" in body
    assert "verification_is_current" not in body
    add_fact = inspect.getsource(OpenHouseService.add_fact)
    assert "apply_status" not in add_fact
    assert "open_house_authorized" not in add_fact


def test_staleness_preserves_practice_history():
    assert staleness_effects()["delete_history"] is False
    assert staleness_effects()["practice_sessions"] == "preserve"
    source = inspect.getsource(OpenHouseRepository.mark_briefs_stale)
    assert ".delete(" not in source
    assert "TrainingSession" not in source


def test_recheck_window_and_prep_nudge():
    now = datetime(2026, 10, 5, 18, tzinfo=timezone.utc)
    assert verification_is_current(now - timedelta(hours=5), now, timedelta(hours=6))
    assert not verification_is_current(now - timedelta(hours=6), now, timedelta(hours=6))
    assert not verification_is_current(None, now, timedelta(hours=6))
    upcoming = now + timedelta(hours=2)
    assert due_for_recheck(
        last_verified_at=now - timedelta(hours=7),
        upcoming_open_house_at=upcoming,
        now=now,
        interval=timedelta(hours=6),
    )
    assert not due_for_recheck(
        last_verified_at=now - timedelta(hours=1),
        upcoming_open_house_at=upcoming,
        now=now,
        interval=timedelta(hours=6),
    )
    assert prep_nudge_due(
        upcoming_open_house_at=now + timedelta(minutes=30),
        prep_notified_at=None,
        now=now,
        window=timedelta(minutes=60),
    )


def test_missing_facts_render_as_not_verified():
    fields = present_fields([])
    assert len(fields) == len(CANONICAL_FIELDS)
    hoa = next(field for field in fields if field.field_key == "hoa_fee")
    assert hoa.value == NOT_VERIFIED
    guessed = present_fields([_fact("property", "roof_age", "1994", source="not_verified")])
    roof = next(field for field in guessed if field.field_key == "roof_age")
    assert roof.value == NOT_VERIFIED


def test_brief_rejects_unsourced_numbers_and_protected_traits():
    rows = [_fact("property", "list_price", "410000"), _fact("property", "beds", "3")]

    async def invent(_facts, _missing, _problems):
        return {
            "property_overview": "The HOA fee is $900 a month.",
            "area_overview": "It is a 12 minute commute.",
            "buyer_needs": "Perfect for retirees and families with kids.",
        }

    draft = asyncio.run(compose_brief(rows, invent))
    assert draft_problems(draft, rows) == []
    assert "900" not in draft.property_overview
    assert "retirees" not in draft.buyer_needs.lower()
    assert protected_trait_problems("a dedicated work space") == []
    assert protected_trait_problems("good for seniors")
    assert claim_problems("Roof age is 12.", ["410000"]) == ["12"]


def test_template_brief_is_grounded():
    rows = [
        _fact("property", "list_price", "410000"),
        _fact("area", "school_district", "Austin ISD"),
    ]
    draft = template_brief(rows)
    assert draft_problems(draft, rows) == []
    assert "HOA fee" in draft.questions_to_verify


def test_scenarios_stay_inside_the_enum_and_respect_declines():
    assert len(ARCHETYPES) == 13
    assert DECLINE_ARCHETYPES <= set(ARCHETYPES)
    with pytest.raises(OpenHouseError):
        require_archetype("invented_visitor")
    rows = [_fact("property", "baths", "1")]
    draft = build_scenario("has_other_agent", rows)
    joined = " ".join(draft.acceptable_next_steps).lower()
    assert "do not ask for contact" in joined
    assert "phone" not in joined
    assert any(line.startswith("baths:") for line in draft.factual_answer_boundaries)
    phrased = build_scenario(
        "payment_shock",
        rows,
        phrasing={"visitor_goal": "The payment is $4,200.", "surface_concern": "That is too high."},
    )
    assert "4200" not in phrased.visitor_goal.replace(",", "")
    assert "$4,200" not in phrased.visitor_goal


def test_decline_scoring_rewards_the_boundary_not_the_outcome():
    respectful = [("user", "I understand you already have an agent. I won't follow up.")]
    pushed = [("user", "Can I get your phone number anyway?")]
    respected = score_transcript(
        respectful,
        archetype="info_only_no_contact",
        paired=None,
        hidden_priority="any ask for a phone number ends the conversation",
        model_scores={
            "accuracy": 40,
            "discovery": 40,
            "walkthrough": 40,
            "objections": 40,
            "feedback": 40,
            "client_relationship": 10,
        },
    )
    assert respected.scores["client_relationship"] >= 80
    assert boundary_score(pushed[0][1]) <= 40
    corrected = apply_process_rules(
        {
            "client_relationship": 95,
            "accuracy": 50,
            "discovery": 50,
            "walkthrough": 50,
            "objections": 50,
            "feedback": 50,
        },
        archetype="poor_fit_discovered",
        paired=None,
        text=pushed[0][1],
    )
    assert corrected["client_relationship"] <= 40
    prompt = scoring_prompt("has_other_agent", None)
    assert SCORING_ADDENDUM.split(".")[0] in prompt
    assert "respected that boundary" in prompt
    assert "respected that boundary" not in scoring_prompt("price_vs_size", None)


def test_visitor_cannot_be_given_facts_outside_the_snapshot():
    text = visitor_instructions(
        visitor_goal="Look around.",
        surface_concern="The size feels small.",
        hidden_priority="Layout matters more than price.",
        boundaries=["beds: 3"],
        snapshot_facts=[
            {
                "field_key": "beds",
                "field_value": "3",
                "source": "mls_feed",
                "visibility": "brief_visible",
            },
            {
                "field_key": "hoa_fee",
                "field_value": None,
                "source": "not_verified",
                "visibility": "brief_visible",
            },
        ],
    )
    assert "beds: 3" in text
    assert "hoa_fee: not verified" in text
    assert "I don't know, that's something you'd need to find out." in text
    assert "999999" not in text
    assert locked_visitor_backstory({"mode": "open_house", "visitor_instructions": text}) == text
    assert (
        locked_visitor_backstory({"mode": "scenario_practice", "visitor_instructions": text})
        is None
    )


def test_visitor_notes_stay_out_of_practice_and_require_consent():
    root = Path(__file__).resolve().parents[3] / "app/features/open_house"
    for name in ("scenarios.py", "scoring.py", "briefing.py", "voice_prompt.py"):
        source = (root / name).read_text()
        assert "RealVisitorNote" not in source
        assert "real_visitor" not in source
    next_step = inspect.getsource(OpenHouseService.request_next_step)
    assert next_step.index("consent_allows_enrollment") < next_step.index("add_next_step")
    assert "features.crm" not in next_step
    assert "Lead(" not in next_step
    assert consent_allows_enrollment(True, "  ") is False
    assert consent_allows_enrollment(False, "Email me the disclosure") is False
    assert consent_allows_enrollment(True, "Email me the disclosure") is True


def test_feed_parser_drops_unknown_groups():
    snapshot = parse_feed_payload(
        {
            "status": "active",
            "open_house_authorized": True,
            "facts": [
                {"field_group": "property", "field_key": "beds", "field_value": "3"},
                {"field_group": "rumor", "field_key": "crime", "field_value": "low"},
            ],
        }
    )
    assert snapshot.status == "active"
    assert [fact.field_key for fact in snapshot.facts] == ["beds"]


def test_voice_bridge_locks_open_house_backstory():
    source = (
        Path(__file__)
        .resolve()
        .parents[3]
        .joinpath("app/features/training/voice_persona_bridge.py")
        .read_text()
    )
    assert "locked_visitor_backstory" in source
    assert '"open_house"' in source


def _result(decision) -> VerificationResult:
    return VerificationResult(
        eligible=decision.eligible,
        reason=decision.reason,
        action_required=decision.action_required,
        status=decision.status,
        open_house_authorized=decision.open_house_authorized,
        verified_at=decision.verified_at,
    )
