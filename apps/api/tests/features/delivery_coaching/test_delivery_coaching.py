"""Fixed delivery thresholds, and the wall between skill flags and how someone talks."""

import ast
import inspect
from types import SimpleNamespace

from app.core.config import Settings
from app.features.delivery_coaching.algorithms import (
    _TEMPLATES,
    TRACK_A_EVENTS,
    CallDeliveryFacts,
    SkillFlag,
    StyleSnapshot,
    confidence_level,
    contains_banned_term,
    delivery_skill_score,
    facts_from_turns,
    manager_skill_line,
    owner_pattern_line,
    pace_sentence,
    select_message,
    skill_flags,
)
from app.features.delivery_coaching.schemas import (
    ManagerPersonRow,
    ManagerSessionResponse,
    OwnerSessionResponse,
    TeamCoachingResponse,
)
from app.features.delivery_coaching.service import DeliveryCoachingService, _manager_payload
from app.models.delivery_coaching import CoachingMessageShown, RepStyleProfile, SkillEvent
from app.models.session_scores import SessionScore


def _facts(**overrides) -> CallDeliveryFacts:
    base = dict(
        duration_seconds=120,
        word_count=240,
        filler_count=20,
        interruption_count=5,
        trailing_volume=0.2,
        pitch_range=20.0,
        volume_variance=0.01,
        pause_after_question_seconds=1.4,
    )
    base.update(overrides)
    return CallDeliveryFacts(**base)


def test_same_flags_for_two_different_ways_of_talking():
    quiet = _facts(pitch_range=15, volume_variance=0.01, pause_after_question_seconds=2.0)
    loud = _facts(pitch_range=180, volume_variance=0.4, pause_after_question_seconds=0.1)
    assert skill_flags(quiet) == skill_flags(loud)
    assert delivery_skill_score(skill_flags(quiet)) == delivery_skill_score(skill_flags(loud))
    assert delivery_skill_score(skill_flags(quiet)) == 50


def test_skill_flags_do_not_read_pitch_energy_or_pause():
    tree = ast.parse(
        inspect.getsource(skill_flags) + "\n" + inspect.getsource(delivery_skill_score)
    )
    attrs = {node.attr for node in ast.walk(tree) if isinstance(node, ast.Attribute)}
    for token in (
        "pitch_range",
        "volume_variance",
        "pause_after_question_seconds",
        "baseline_wpm",
        "baseline_energy_level",
    ):
        assert token not in attrs
    assert TRACK_A_EVENTS == frozenset({"filler_word", "interruption", "trailing_volume_on_close"})


def test_missing_audio_does_not_invent_a_flag():
    spoken = _facts(interruption_count=0, trailing_volume=None, filler_count=0)
    assert skill_flags(spoken) == []
    short = _facts(duration_seconds=12, filler_count=30, interruption_count=0, trailing_volume=None)
    assert skill_flags(short) == []


def test_confidence_bands_and_dispute():
    assert confidence_level(4) == "low"
    assert confidence_level(5) == "medium"
    assert confidence_level(14) == "medium"
    assert confidence_level(15) == "high"
    assert confidence_level(12, disputed_at=10) == "low"
    assert confidence_level(15, disputed_at=10) == "high"


def test_personalization_stays_off_and_low_confidence_uses_the_shared_sentence():
    assert Settings.model_fields["DELIVERY_COACHING_PERSONALIZATION_ENABLED"].default is False
    flags = [SkillFlag("trailing_volume_on_close", 0.2)]
    calm = StyleSnapshot(140, 20, "low", 1.2, 20, "high")
    shared = select_message(flags, calm, personalization_enabled=False)
    assert shared is not None
    assert shared.style_tag_used == "universal"
    assert shared.message == _TEMPLATES["trailing_volume_on_close"]["universal"]
    unsure = StyleSnapshot(140, 20, "low", 1.2, 2, "low")
    gated = select_message(flags, unsure, personalization_enabled=True)
    assert gated is not None and gated.style_tag_used == "universal"
    fitted = select_message(flags, calm, personalization_enabled=True)
    assert fitted is not None and fitted.style_tag_used == "low"
    assert fitted.message != shared.message


def test_user_facing_sentences_skip_internal_words():
    texts = [pace_sentence(StyleSnapshot(150, None, "medium", None, 6, "medium"))]
    texts.append(manager_skill_line("Mina", "filler_word", 4, 6, True))
    texts.append(owner_pattern_line("interruption", 3, 40))
    for group in _TEMPLATES.values():
        texts.extend(group.values())
    for text in texts:
        assert text
        assert not contains_banned_term(text)


def test_style_table_cannot_join_into_scores():
    assert list(RepStyleProfile.__table__.foreign_keys) == []
    assert not RepStyleProfile.__mapper__.relationships
    for model in (SkillEvent, CoachingMessageShown, SessionScore):
        for key in model.__table__.foreign_keys:
            assert key.column.table.name != "rep_style_profiles"


def test_manager_and_owner_payloads_have_no_style_fields():
    banned = {
        "baseline_wpm",
        "baseline_pitch_range",
        "baseline_energy_level",
        "baseline_pause_tendency",
        "personality",
        "style_tag_used",
        "confidence_level",
        "sample_count",
        "recent_samples",
        "pace_note",
    }
    for model in (
        ManagerSessionResponse,
        OwnerSessionResponse,
        TeamCoachingResponse,
        ManagerPersonRow,
    ):
        assert banned.isdisjoint(model.model_fields)

    profile = SimpleNamespace(full_name="Mina Cole", email="mina@example.com")
    flags = [SkillFlag("trailing_volume_on_close", 0.2)]
    leaked = SimpleNamespace(
        style_tag_used="low",
        event_type="trailing_volume_on_close",
        message_text="Your calm tone builds trust. Keep that same energy through your very last line.",
    )
    shown = _manager_payload(profile, flags, leaked, 6)
    dumped = shown.model_dump()
    assert shown.tip_shown is None
    assert "calm" not in shown.summary
    assert banned.isdisjoint(dumped)
    assert "Mina" in shown.summary


def test_manager_views_do_not_read_the_style_table():
    source = "\n".join(
        inspect.getsource(fn)
        for fn in (
            DeliveryCoachingService.rep_skill_view,
            DeliveryCoachingService.team_view,
            DeliveryCoachingService._manager_from_history,
            DeliveryCoachingService._org_patterns,
            DeliveryCoachingService._manager_response,
            DeliveryCoachingService._owner_response,
        )
    )
    assert "style_row" not in source
    assert "RepStyleProfile" not in source


def test_interruptions_come_only_from_an_explicit_signal():
    turns = [
        {"speaker": "ai", "message": "What is the budget?", "timestamp_seconds": 0},
        {"speaker": "user", "message": "We can look at that next week.", "timestamp_seconds": 2},
        {
            "speaker": "user",
            "message": "Wait, let me stop you there.",
            "timestamp_seconds": 8,
            "metadata": {"interrupted": True},
        },
    ]
    facts = facts_from_turns(turns, 60)
    assert facts.interruption_count == 1
    plain = facts_from_turns(turns[:2], 60)
    assert plain.interruption_count == 0
