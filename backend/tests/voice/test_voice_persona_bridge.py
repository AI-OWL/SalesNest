"""Tests for training persona → voice agent mapping."""

from app.features.personas.dto import PersonaResponse
from app.features.training.voice_persona_bridge import ocean_from_persona, voice_persona_bundle
from datetime import datetime
from uuid import uuid4


def test_ocean_from_disc_d():
    p = {"disc_type": "D", "name": "X"}
    o = ocean_from_persona(p)
    assert o["E"] > o["A"]


def test_ocean_from_big5():
    p = {
        "big5_traits": {
            "openness": 80,
            "conscientiousness": 70,
            "extraversion": 40,
            "agreeableness": 60,
            "neuroticism": 50,
        }
    }
    o = ocean_from_persona(p)
    assert o["O"] == 80
    assert o["E"] == 40


def test_voice_persona_bundle_db_persona():
    pr = PersonaResponse(
        id=uuid4(),
        name="Alex Chen",
        industry="FinTech",
        disc_type="C",
        personality_type_16="INTJ-A",
        persona_cluster="Strategist",
        big5_traits={"openness": 72, "conscientiousness": 88, "extraversion": 35, "agreeableness": 50, "neuroticism": 40},
        source_lead_id=None,
        gender=None,
        age_range=None,
        tone="Measured",
        objection_patterns=["Security review", "Budget cycle"],
        background="Former engineer",
        system_prompt="You are a skeptical VP evaluating vendors.",
        is_active=True,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    v, ocean, display = voice_persona_bundle(pr)
    assert v["voice_opening_mode"] == "prospect"
    assert "Alex Chen" in v["backstory"]
    assert "skeptical VP" in v["backstory"]
    assert display == "Alex Chen"
    assert ocean["C"] == 88
