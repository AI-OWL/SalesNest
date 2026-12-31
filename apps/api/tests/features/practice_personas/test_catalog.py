from pathlib import Path

from app.features.practice_personas.catalog import (
    PEOPLE,
    catalog,
    counts,
    get_catalog_persona,
    portrait_url,
    voice_matches_gender,
    voice_settings_for,
)
from app.voice.training_call_type import CALL_TYPES

PORTRAIT_DIR = Path(__file__).resolve().parents[5] / "frontend" / "public" / "personas"


def test_each_call_type_has_more_than_thirty_personas():
    assert len(PEOPLE) > 30
    assert counts() == {kind: len(PEOPLE) for kind in CALL_TYPES}
    for kind in CALL_TYPES:
        rows = catalog(kind)
        assert len(rows) > 30
        assert len({r["id"] for r in rows}) == len(rows)
        assert all(r["call_type"] == kind for r in rows)
        assert all(r["job_title"] and r["system_prompt"] for r in rows)
        assert all(voice_matches_gender(r["voice_id"], r["gender"]) for r in rows)
        assert all(
            r["portrait_url"] == f"/personas/{r['name'].lower().replace(' ', '-')}.jpg"
            for r in rows
        )
        assert all((PORTRAIT_DIR / Path(r["portrait_url"]).name).is_file() for r in rows)


def test_persona_prompt_follows_profession_and_call_type():
    cold = get_catalog_persona("cold_call:jane-bowen")
    renewal = get_catalog_persona("renewal:jane-bowen")
    assert cold and renewal
    assert "Director of Sales" in cold["system_prompt"]
    assert "pipeline coverage" in cold["system_prompt"]
    assert (
        "not expecting this call" in cold["situation"].lower()
        or "not expecting" in cold["situation"]
    )
    assert "renewal" in renewal["situation"].lower()
    assert cold["voice_id"] == renewal["voice_id"]
    assert cold["gender"] == "female"


def test_developer_persona_stays_technical():
    dev = get_catalog_persona("discovery:leo-martins")
    assert dev
    assert "Backend Developer" in dev["system_prompt"]
    assert "implementation details" in dev["concern"]


def test_custom_voice_must_match_gender_and_tone_changes_delivery():
    jane = get_catalog_persona("cold_call:jane-bowen")
    assert jane and voice_matches_gender(jane["voice_id"], "female")
    assert not voice_matches_gender(jane["voice_id"], "male")
    assert (
        voice_settings_for("direct and impatient")["style"] > voice_settings_for("patient")["style"]
    )
    assert portrait_url("Jane Bowen", "female") == "/personas/jane-bowen.jpg"
    male_portraits = {portrait_url(person[0], "male") for person in PEOPLE if person[3] == "male"}
    female_portraits = {
        portrait_url(person[0], "female") for person in PEOPLE if person[3] == "female"
    }
    assert portrait_url("Custom Buyer", "male") in male_portraits
    assert portrait_url("Custom Buyer", "female") in female_portraits
