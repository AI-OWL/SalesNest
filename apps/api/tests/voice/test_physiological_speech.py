"""LiveKit buyers speak with source-filter mechanics, and turns stay under 800ms of wait."""

from app.voice.persona.physiological_speech import (
    ENDPOINTING_CAP_SECONDS,
    PhysiologicalPersona,
    endpointing_budget,
    opening_pickup_instructions,
    persona_binds_dave_identity,
    render_physiological_block,
    resolve_physiological_persona,
)


def test_every_buyer_gets_breath_pitch_and_mouth_cues():
    block = render_physiological_block(PhysiologicalPersona.SOURCE_FILTER, bind_dave_identity=False)
    assert "[sigh]" in block
    assert "never on your first spoken line" in block
    assert "—" in block
    assert "Tch..." in block
    assert "how can I help you" in block
    assert "Dave" not in block


def test_explicit_dave_switch_uses_his_name_and_short_lines():
    meta = {"emotion_persona": "irritated_exec_dave"}
    persona = resolve_physiological_persona(meta, {"dominant_emotion": "neutral"})
    assert persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE
    assert persona_binds_dave_identity(persona, meta)
    block = render_physiological_block(persona, bind_dave_identity=True)
    assert "You are Dave" in block
    assert "under 8 words" in block
    assert "Never apologize" in block


def test_angry_catalog_buyer_keeps_their_own_name():
    persona = resolve_physiological_persona({}, {"dominant_emotion": "anger"})
    assert persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE
    assert not persona_binds_dave_identity(persona, {})
    block = render_physiological_block(persona, bind_dave_identity=False)
    assert "Do not rename yourself Dave" in block
    assert "You are Dave" not in block


def test_opening_pickup_bans_sigh_for_neutral_buyer():
    line = opening_pickup_instructions(PhysiologicalPersona.SOURCE_FILTER)
    assert "No [sigh]" in line


def test_endpointing_stays_under_the_latency_cap():
    for persona in PhysiologicalPersona:
        low, high = endpointing_budget(persona)
        assert 0.15 <= low <= high <= ENDPOINTING_CAP_SECONDS
        assert high <= 0.8
