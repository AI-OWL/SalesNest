from app.voice.audio.input_validator import InputValidator
from app.voice.emotions.emotion_registry import EMOTION_REGISTRY, EmotionProfile
from app.voice.emotions.emotion_state_machine import EmotionStateMachine


def test_emotion_registry_complete_profiles():
    assert len(EMOTION_REGISTRY) >= 80
    for _eid, prof in EMOTION_REGISTRY.items():
        assert isinstance(prof, EmotionProfile)
        assert len(prof.llm_behavior_instructions.split()) >= 12


def test_emotion_state_machine_process_and_injection():
    sm = EmotionStateMachine("cautiously_optimistic", persona_intensity_multiplier=1.0)
    sm.process_rep_utterance(
        "This is stupid and a complete waste of my time",
        -0.9,
        persona_name_used=False,
    )
    inj = sm.get_current_llm_injection()
    assert "prospect" in inj.lower() or "call" in inj.lower()


def test_input_validator_rejects_laughter():
    v = InputValidator(min_stt_confidence=None)
    assert not v.validate("hahahaha").is_valid
    assert not v.validate("hh").is_valid
    assert not v.validate("   ").is_valid
    assert not v.validate("...").is_valid


def test_input_validator_german_only():
    v = InputValidator(min_stt_confidence=None)
    r = v.validate("das ist ein deutscher satz ohne englische wörter hier")
    assert not r.is_valid


def test_input_validator_accepts_english():
    v = InputValidator(min_stt_confidence=None)
    assert v.validate("Hello, I wanted to follow up about pricing today.").is_valid
    assert v.validate("What is the total cost for ten seats?").is_valid
    assert v.validate("Absolutely yes").is_valid


def test_input_validator_training_mode_keeps_domain_english_fragments():
    v = InputValidator(min_stt_confidence=None, compat_training=True)
    # This previously got flagged as likely_non_english in compat mode.
    assert v.validate("Asked me one discovery question.").is_valid
    assert v.validate("Need pricing timeline and integration details.").is_valid
