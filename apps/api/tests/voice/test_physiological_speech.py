"""LiveKit buyers speak with source-filter mechanics, and turns stay under 800ms of wait."""

from app.voice.persona.physiological_speech import (
    ENDPOINTING_CAP_SECONDS,
    PhysiologicalPersona,
    endpointing_budget,
    persona_binds_dave_identity,
    prosody_reminder,
    render_physiological_block,
    resolve_physiological_persona,
)
from app.voice.persona.ssml_builder import normalise_for_tts, strip_stage_directions


def test_every_buyer_forbids_spoken_stage_directions():
    block = render_physiological_block(PhysiologicalPersona.SOURCE_FILTER, bind_dave_identity=False)
    assert "NEVER write stage directions" in block
    assert "[sigh]" in block  # mentioned as forbidden example
    assert "how can I help you" in block
    assert "Dave" not in block


def test_turn_reminder_forbids_spoken_cues_and_exit_objections():
    reminder = prosody_reminder(PhysiologicalPersona.SOURCE_FILTER, bind_dave_identity=False)
    assert "never write" in reminder.lower() or "sigh" in reminder.lower()
    assert "next step" in reminder.lower() or "wrapping" in reminder.lower()
    assert "discovery" in reminder.lower()


def test_strip_stage_directions_removes_spoken_emotion_labels():
    assert "budget" in strip_stage_directions("[sigh] Look, the budget is tight.")
    assert "sigh" not in strip_stage_directions("[sigh] Look, the budget is tight.").lower()
    assert "breath" not in strip_stage_directions("breath Okay, go ahead.").lower()
    cleaned = normalise_for_tts("[breath] Hello there")
    assert "hello" in cleaned.lower()
    assert "breath" not in cleaned.lower()


def test_explicit_dave_switch_uses_his_name():
    meta = {"emotion_persona": "irritated_exec_dave"}
    persona = resolve_physiological_persona(meta, {"dominant_emotion": "neutral"})
    assert persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE
    assert persona_binds_dave_identity(persona, meta)
    block = render_physiological_block(persona, bind_dave_identity=True)
    assert "You are Dave" in block
    assert "Never apologize" in block or "help desk" in block


def test_angry_catalog_buyer_keeps_their_own_name_and_gender():
    persona = resolve_physiological_persona({}, {"dominant_emotion": "anger"})
    assert persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE
    assert not persona_binds_dave_identity(persona, {})
    block = render_physiological_block(persona, bind_dave_identity=False)
    assert "Do not rename yourself Dave" in block
    assert "Keep the same gender" in block
    assert "You are Dave" not in block


def test_endpointing_stays_under_the_latency_cap():
    for persona in PhysiologicalPersona:
        low, high = endpointing_budget(persona)
        assert 0.15 <= low <= high <= ENDPOINTING_CAP_SECONDS
        assert high <= 0.8
