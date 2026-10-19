"""Practice-call gate: two scenarios per domain, contact normalization, locked line."""

import pytest
from fastapi import HTTPException

from app.features.landing.practice_catalog import DOMAIN_NAMES, public_catalog
from app.features.landing.practice_gate import (
    ContactError,
    hash_secret,
    normalize_email,
    normalize_email_optional,
    normalize_phone,
    secrets_match,
)
from app.features.landing.routes import VoiceTurnRequest, landing_voice_catalog, landing_voice_reply
from app.features.landing.scenario_writer import fallback_scenarios, parse_model_scenarios


def test_catalog_is_names_only_and_custom_domains_get_two_buyers():
    public = public_catalog()
    assert len(public["domains"]) == len(DOMAIN_NAMES)
    assert all(set(item) == {"id", "label"} for item in public["domains"])
    assert "blurb" not in str(public)
    buyers = fallback_scenarios("Solar installation")
    assert len(buyers) == 2
    assert buyers[0]["gender"] != buyers[1]["gender"]
    assert "solar installation" in buyers[0]["system_prompt"].lower()
    assert "solar installation" in buyers[0]["opening"].lower()
    parsed = parse_model_scenarios(
        "Florist",
        '{"scenarios":[{"label":"Wedding rush","summary":"A bride is calling.","buyer_name":"Lina Cho","buyer_title":"Bride","gender":"female","hook":"Rushed.","opening":"Hi, this is Lina. I need flowers for Saturday.","fallback":"Can you actually deliver Saturday?","posture":"You are planning a wedding."},{"label":"Shop owner","summary":"A shop is restocking.","buyer_name":"Omar Diaz","buyer_title":"Shop owner","gender":"male","hook":"Price sensitive.","opening":"Omar here. Your last quote was high.","fallback":"Why is this more than last month?","posture":"You run a flower shop."}]}',
    )
    assert parsed is not None
    assert parsed[0]["id"] == "scenario-1"
    assert "florist" in parsed[1]["system_prompt"].lower()
    assert "opening" not in public_scenario_keys(parsed[0])


def public_scenario_keys(scenario: dict) -> set[str]:
    from app.features.landing.scenario_writer import public_scenario

    return set(public_scenario(scenario))


def test_phone_and_email_normalization():
    assert normalize_phone("(415) 555-2671") == "+14155552671"
    assert normalize_phone("4155552671") == "+14155552671"
    assert normalize_phone("1-415-555-2671") == "+14155552671"
    assert normalize_phone("+44 20 7946 0958") == "+442079460958"
    assert normalize_email("  Ada@Example.com ") == "ada@example.com"
    assert normalize_email_optional("") == ""
    assert normalize_email_optional(None) == ""
    with pytest.raises(ContactError):
        normalize_phone("123")
    with pytest.raises(ContactError):
        normalize_email("not-an-email")


def test_codes_match_only_the_issued_secret():
    issued = hash_secret("lead-1", "email", "123456")
    assert secrets_match(issued, hash_secret("lead-1", "email", "123456"))
    assert not secrets_match(issued, hash_secret("lead-1", "email", "000000"))
    assert not secrets_match(issued, hash_secret("lead-2", "email", "123456"))
    assert not secrets_match(None, hash_secret("lead-1", "email", "123456"))


class _Request:
    headers: dict = {}
    query_params: dict = {}


@pytest.mark.asyncio
async def test_catalog_and_locked_call_do_not_need_a_session_row():
    catalog = await landing_voice_catalog()
    assert catalog["domains"]
    assert "scenarios" not in catalog["domains"][0]

    with pytest.raises(HTTPException) as blocked:
        await landing_voice_reply(
            VoiceTurnRequest(persona_id="saas-jordan", user_text="hello"),
            _Request(),
        )
    assert blocked.value.status_code == 401
