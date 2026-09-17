"""Unit tests for buyer emotional-state model + transitions."""

from __future__ import annotations

from app.voice.emotion.buyer_emotion_assessor import heuristic_assess_turn
from app.voice.emotion.buyer_emotional_state import (
    EmotionalState,
    EmotionRuntime,
    MomentEventType,
    TransitionDirection,
    TurnAssessment,
    apply_turn_assessment,
    derive_initial_emotional_state,
    score_emotional_handling,
    stamp_emotion_metadata,
)
from app.voice.emotion.render_emotional_state import render_emotional_state_instructions


def test_cold_outbound_starts_guarded_for_steady():
    state = derive_initial_emotional_state(
        call_direction="outbound",
        training_case="typical",
        disc_type="S",
        scenario_type="cold",
    )
    assert state == EmotionalState.GUARDED


def test_inbound_starts_neutral_for_steady():
    state = derive_initial_emotional_state(
        call_direction="inbound",
        disc_type="S",
    )
    assert state == EmotionalState.NEUTRAL


def test_disc_d_starts_one_lower():
    state = derive_initial_emotional_state(
        call_direction="inbound",
        disc_type="D",
    )
    assert state == EmotionalState.GUARDED


def test_disc_i_starts_one_higher():
    state = derive_initial_emotional_state(
        call_direction="outbound",
        disc_type="I",
        scenario_type="cold",
    )
    assert state == EmotionalState.NEUTRAL


def test_disc_c_always_neutral():
    state = derive_initial_emotional_state(
        call_direction="outbound",
        disc_type="C",
        scenario_type="cold",
    )
    assert state == EmotionalState.NEUTRAL


def test_assessment_ceiling_blocks_engaged():
    state = derive_initial_emotional_state(
        call_direction="inbound",
        disc_type="I",
        training_case="best_case",
        assessment_mode=True,
    )
    assert state == EmotionalState.OPEN


def test_max_one_level_per_turn():
    rt = EmotionRuntime(
        state=EmotionalState.GUARDED,
        initial_state=EmotionalState.GUARDED,
        disc_type="I",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="What challenges are you facing with scheduling?",
    )
    assert rt.state == EmotionalState.NEUTRAL


def test_steady_needs_two_ups():
    rt = EmotionRuntime(
        state=EmotionalState.GUARDED,
        initial_state=EmotionalState.GUARDED,
        disc_type="S",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="What are you hoping to improve?",
    )
    assert rt.state == EmotionalState.GUARDED
    assert rt.consecutive_up == 1
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="Tell me more about the timeline.",
    )
    assert rt.state == EmotionalState.NEUTRAL


def test_dominant_down_on_pitch():
    rt = EmotionRuntime(
        state=EmotionalState.NEUTRAL,
        initial_state=EmotionalState.NEUTRAL,
        disc_type="D",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.HOLD, "pitch", ["pitch"]),
        trigger_text="Our platform helps companies like yours.",
    )
    assert rt.state == EmotionalState.GUARDED


def test_rapport_built_moment():
    rt = EmotionRuntime(
        state=EmotionalState.GUARDED,
        initial_state=EmotionalState.GUARDED,
        disc_type="I",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "pain", ["pain_point", "discovery"]),
        trigger_text="I know implementation timelines have been a headache.",
    )
    types = {e.event_type for e in rt.moment_events}
    assert MomentEventType.RAPPORT_BUILT.value in types


def test_premature_push_moment():
    rt = EmotionRuntime(
        state=EmotionalState.GUARDED,
        initial_state=EmotionalState.GUARDED,
        disc_type="S",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(
            TransitionDirection.DOWN,
            "early close",
            ["premature_push"],
        ),
        trigger_text="Can we book a demo for tomorrow?",
    )
    types = {e.event_type for e in rt.moment_events}
    assert MomentEventType.PREMATURE_PUSH.value in types


def test_heuristic_flags_canned_and_pitch():
    a = heuristic_assess_turn(
        user_text="I totally understand. Our solution helps teams like yours scale.",
        emotional_state=EmotionalState.GUARDED,
    )
    assert a.direction == TransitionDirection.DOWN
    assert "canned" in a.signals or "pitch" in a.signals


def test_heuristic_discovery_up():
    a = heuristic_assess_turn(
        user_text="What challenges are you facing with your current process?",
        emotional_state=EmotionalState.GUARDED,
    )
    assert a.direction == TransitionDirection.UP
    assert "discovery" in a.signals


def test_heuristic_pain_point_signal():
    a = heuristic_assess_turn(
        user_text=(
            "I know you're struggling with ramp time and losing deals because "
            "of the coverage gap on your team."
        ),
        emotional_state=EmotionalState.GUARDED,
    )
    assert "pain_point" in a.signals
    assert a.direction == TransitionDirection.UP


def test_heuristic_canned_pain_not_pain_point():
    a = heuristic_assess_turn(
        user_text="I understand your pain — our platform really helps.",
        emotional_state=EmotionalState.GUARDED,
    )
    assert "pain_point" not in a.signals


def test_heuristic_objection_dismiss_on_pending_objection():
    a = heuristic_assess_turn(
        user_text="But actually our product is completely different.",
        emotional_state=EmotionalState.GUARDED,
        recent_buyer_text="We're not interested — too expensive right now.",
    )
    assert "objection_dismiss" in a.signals


def test_heuristic_short_reply_dismisses_pending_objection():
    a = heuristic_assess_turn(
        user_text="We handle that.",
        emotional_state=EmotionalState.GUARDED,
        recent_buyer_text="My concern is budget — no budget this quarter.",
    )
    assert "objection_dismiss" in a.signals


def test_c_disc_moves_up_on_heuristic_data_proof():
    """C UP gate needs data_proof/social_proof — heuristic must emit those for apply_turn."""
    a = heuristic_assess_turn(
        user_text="Customers like you saw 30% ROI — the case study data shows a clear benchmark.",
        emotional_state=EmotionalState.GUARDED,
    )
    assert "data_proof" in a.signals or "social_proof" in a.signals
    assert a.direction == TransitionDirection.UP
    rt = EmotionRuntime(
        state=EmotionalState.GUARDED,
        initial_state=EmotionalState.GUARDED,
        disc_type="C",
        difficulty="medium",
    )
    apply_turn_assessment(rt, a, trigger_text=a.reason)
    assert rt.state == EmotionalState.NEUTRAL


def test_d_disc_moves_up_on_heuristic_pain_point():
    a = heuristic_assess_turn(
        user_text="Your team is struggling with quota miss and turnover after the last reorg.",
        emotional_state=EmotionalState.GUARDED,
    )
    assert "pain_point" in a.signals
    rt = EmotionRuntime(
        state=EmotionalState.GUARDED,
        initial_state=EmotionalState.GUARDED,
        disc_type="D",
        difficulty="medium",
    )
    apply_turn_assessment(rt, a, trigger_text=a.reason)
    assert rt.state == EmotionalState.NEUTRAL


def test_stamp_metadata_idempotent():
    meta = stamp_emotion_metadata(
        {"mode": "scenario_practice", "call_direction": "outbound"},
        disc_type="D",
        call_direction="outbound",
    )
    assert meta["emotional_state"] == EmotionalState.GUARDED.value
    again = stamp_emotion_metadata(meta, disc_type="D", call_direction="outbound")
    assert again["emotional_state"] == meta["emotional_state"]


def test_render_instructions_no_explicit_feeling_leak_instruction():
    block = render_emotional_state_instructions(
        emotional_state=EmotionalState.OPEN,
        disc_type="I",
    )
    assert "CURRENT STATE: OPEN" in block
    assert "Never say how you" in block or "ONLY through behavior" in block
    assert "stories" in block.lower() or "colleagues" in block.lower()


def test_d_guarded_is_impatient_not_hostile():
    block = render_emotional_state_instructions(
        emotional_state=EmotionalState.GUARDED,
        disc_type="D",
    )
    assert "OPENING TONE RULE" in block
    assert "NEVER sounds angry" in block
    assert "make it quick" in block.lower() or "two minutes" in block.lower()
    assert "FORBIDDEN openers" in block
    assert "NOT angry" in block
    assert "dismissive" not in block.lower()
    # Hostile phrasing only appears as a forbidden example, never as prescribed behavior.
    before_forbidden = block.split("FORBIDDEN openers")[0]
    assert "I don't have time for this" not in before_forbidden
    assert "Blunt, dismissive" not in block


def test_i_guarded_is_friendly_not_passive_aggressive():
    block = render_emotional_state_instructions(
        emotional_state=EmotionalState.GUARDED,
        disc_type="I",
    )
    assert "Friendly but evasive" in block or "friendly but evasive" in block.lower()
    assert "passive-aggressive" in block.lower()  # called out as NOT
    assert "appreciate the call" in block.lower() or "send me some info" in block.lower()


def test_s_guarded_is_quietly_polite_not_sullen():
    block = render_emotional_state_instructions(
        emotional_state=EmotionalState.GUARDED,
        disc_type="S",
    )
    assert "Quietly polite" in block or "quietly polite" in block.lower()
    assert "sullen" in block.lower()  # called out as NOT
    assert "I'll need to think about it" in block


def test_thin_states_have_forbidden_lines():
    for disc, state in (
        ("I", EmotionalState.GUARDED),
        ("I", EmotionalState.NEUTRAL),
        ("S", EmotionalState.GUARDED),
        ("S", EmotionalState.NEUTRAL),
        ("C", EmotionalState.GUARDED),
    ):
        block = render_emotional_state_instructions(emotional_state=state, disc_type=disc)
        assert "FORBIDDEN" in block, f"{disc} {state.value} missing FORBIDDEN"


def test_c_guarded_has_methodology_bullets():
    block = render_emotional_state_instructions(
        emotional_state=EmotionalState.GUARDED,
        disc_type="C",
    )
    assert "sample size" in block.lower() or "in market" in block.lower()
    assert "FORBIDDEN" in block
    assert "emotional warmth" in block.lower()


def test_render_includes_scenario_type():
    block = render_emotional_state_instructions(
        emotional_state=EmotionalState.GUARDED,
        disc_type="C",
        scenario_type="demo",
    )
    assert "SCENARIO TYPE: demo" in block


def test_classify_scenario_type_prefers_tags_over_quirky_title():
    from app.voice.emotion.buyer_emotional_state import classify_scenario_type

    assert (
        classify_scenario_type(
            title="Sunrise Pipeline Sync With Jordan",
            tags=["follow_up", "saas"],
            description="Second call after last week's discovery.",
        )
        == "follow_up"
    )
    assert classify_scenario_type(call_direction="inbound", title="Anything") == "inbound"
    assert classify_scenario_type(title="Untitled practice", tags=["demo"]) == "demo"


def test_open_and_engaged_blocks_have_samples_and_forbidden():
    cases = [
        (
            "D",
            EmotionalState.OPEN,
            "walk me through what implementation",
            "sudden warmth",
        ),
        (
            "D",
            EmotionalState.ENGAGED,
            "Who do I need to talk to",
            "effusive enthusiasm",
        ),
        (
            "I",
            EmotionalState.OPEN,
            "last company",
            "all-business",
        ),
        (
            "I",
            EmotionalState.ENGAGED,
            "show this to my VP",
            "pushing for a contract",
        ),
        (
            "S",
            EmotionalState.OPEN,
            "already implemented",
            "suddenly decisive",
        ),
        (
            "S",
            EmotionalState.ENGAGED,
            "first 30 days",
            "solo decision",
        ),
        (
            "C",
            EmotionalState.OPEN,
            "case study with companies our size",
            "emotional warmth",
        ),
        (
            "C",
            EmotionalState.ENGAGED,
            "full implementation spec",
            "rushing to a decision",
        ),
    ]
    for disc, state, sample_fragment, forbidden_hint in cases:
        block = render_emotional_state_instructions(emotional_state=state, disc_type=disc)
        assert sample_fragment.lower() in block.lower(), f"{disc} {state}"
        assert "FORBIDDEN" in block, f"{disc} {state} missing FORBIDDEN"
        assert forbidden_hint.lower() in block.lower(), f"{disc} {state} missing {forbidden_hint}"
        # OPEN/ENGAGED should be richer than a one-liner
        bullets = [ln for ln in block.splitlines() if ln.strip().startswith("- ")]
        assert len(bullets) >= 4, f"{disc} {state} only {len(bullets)} bullets"


def test_neutral_to_open_transition_phrases():
    expected = {
        "D": "Alright, I'm listening. What does this actually do?",
        "I": "Okay you've got me curious — tell me more about that.",
        "S": "That's interesting. How have other teams handled it?",
        "C": "That's a valid point. What data do you have to back that up?",
    }
    for disc, phrase in expected.items():
        block = render_emotional_state_instructions(
            emotional_state=EmotionalState.NEUTRAL,
            disc_type=disc,
        )
        assert phrase in block, f"{disc} missing transition phrase"


def test_score_emotional_handling_uses_moments():
    result = score_emotional_handling(
        initial_state=EmotionalState.GUARDED,
        peak_state=EmotionalState.OPEN,
        final_state=EmotionalState.OPEN,
        turn_log=[
            {"turn": 1, "from": "guarded", "to": "neutral", "direction": "up"},
            {"turn": 2, "from": "neutral", "to": "open", "direction": "up"},
        ],
        moment_events=[
            {"event_type": "RAPPORT_BUILT", "turn_number": 1, "trigger_text": "pain point"},
            {"event_type": "TRUST_SIGNAL", "turn_number": 2, "trigger_text": "opened"},
            {
                "event_type": "PEAK_ENGAGEMENT",
                "turn_number": 3,
                "trigger_text": "should not apply if peak is open",
            },
        ],
    )
    assert 0 <= result["emotional_handling"] <= 100
    assert result["peak_component"] == 65
    assert len(result["debrief_observations"]) >= 1


def test_easy_cold_starts_neutral_for_steady():
    state = derive_initial_emotional_state(
        call_direction="outbound",
        disc_type="S",
        scenario_type="cold",
        difficulty="easy",
    )
    assert state == EmotionalState.NEUTRAL


def test_hard_always_starts_guarded_for_steady():
    state = derive_initial_emotional_state(
        call_direction="inbound",
        disc_type="S",
        scenario_type="follow_up",
        difficulty="hard",
    )
    assert state == EmotionalState.GUARDED


def test_easy_up_in_one_turn_for_influential():
    rt = EmotionRuntime(
        state=EmotionalState.GUARDED,
        initial_state=EmotionalState.GUARDED,
        disc_type="I",
        difficulty="easy",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="What challenges are you facing?",
    )
    assert rt.state == EmotionalState.NEUTRAL


def test_hard_up_needs_two_consecutive_for_influential():
    rt = EmotionRuntime(
        state=EmotionalState.GUARDED,
        initial_state=EmotionalState.GUARDED,
        disc_type="I",
        difficulty="hard",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="What challenges are you facing?",
    )
    assert rt.state == EmotionalState.GUARDED
    assert rt.consecutive_up == 1
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="Tell me more about the timeline.",
    )
    assert rt.state == EmotionalState.NEUTRAL


def test_easy_down_needs_two_consecutive():
    rt = EmotionRuntime(
        state=EmotionalState.NEUTRAL,
        initial_state=EmotionalState.NEUTRAL,
        disc_type="I",
        difficulty="easy",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.DOWN, "pitch", ["pitch"]),
        trigger_text="Our platform helps companies like yours.",
    )
    assert rt.state == EmotionalState.NEUTRAL
    assert rt.consecutive_down == 1
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.DOWN, "pitch", ["pitch"]),
        trigger_text="Let me tell you what we offer.",
    )
    assert rt.state == EmotionalState.GUARDED


def test_hard_recovery_window_is_five_turns():
    rt = EmotionRuntime(
        state=EmotionalState.NEUTRAL,
        initial_state=EmotionalState.NEUTRAL,
        disc_type="I",
        difficulty="hard",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.DOWN, "pitch", ["pitch"]),
        trigger_text="Our solution is great.",
    )
    assert rt.state == EmotionalState.GUARDED
    drop_turn = rt.turn_number
    # Two HOLDs then two UPs (hard needs 2 consecutive) — still within 5-turn window
    apply_turn_assessment(
        rt, TurnAssessment(TransitionDirection.HOLD, "chat", []), trigger_text="Okay."
    )
    apply_turn_assessment(
        rt, TurnAssessment(TransitionDirection.HOLD, "chat", []), trigger_text="Got it."
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="What would success look like for you?",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="How is the team handling this today?",
    )
    assert rt.state == EmotionalState.NEUTRAL
    types = {e.event_type for e in rt.moment_events}
    assert MomentEventType.RECOVERY.value in types
    assert rt.turn_number - drop_turn <= 5


def test_hard_recovery_missed_after_window():
    """Past the 5-turn hard window, climbing back is not tagged RECOVERY."""
    rt = EmotionRuntime(
        state=EmotionalState.NEUTRAL,
        initial_state=EmotionalState.NEUTRAL,
        disc_type="I",
        difficulty="hard",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.DOWN, "pitch", ["pitch"]),
        trigger_text="Our solution is great.",
    )
    for _ in range(6):
        apply_turn_assessment(
            rt, TurnAssessment(TransitionDirection.HOLD, "chat", []), trigger_text="Hmm."
        )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="What are you hoping to improve?",
    )
    apply_turn_assessment(
        rt,
        TurnAssessment(TransitionDirection.UP, "discovery", ["discovery"]),
        trigger_text="Tell me about the current process.",
    )
    assert rt.state == EmotionalState.NEUTRAL
    types = {e.event_type for e in rt.moment_events}
    assert MomentEventType.RECOVERY.value not in types


def test_difficulty_section_in_prompt():
    block = render_emotional_state_instructions(
        emotional_state=EmotionalState.GUARDED,
        disc_type="D",
        difficulty="hard",
    )
    assert "DIFFICULTY: HARD" in block
    assert "harder to move" in block.lower()
    easy = render_emotional_state_instructions(
        emotional_state=EmotionalState.NEUTRAL,
        disc_type="S",
        difficulty="easy",
    )
    assert "DIFFICULTY: EASY" in easy
    assert "patient and forgiving" in easy.lower()


def test_stamp_includes_difficulty_from_scenario():
    meta = stamp_emotion_metadata(
        {"mode": "scenario_practice", "difficulty": "hard", "call_direction": "outbound"},
        disc_type="S",
        call_direction="outbound",
        scenario_type="cold",
        difficulty="hard",
    )
    assert meta["emotion_difficulty"] == "hard"
    assert meta["initial_emotional_state"] == EmotionalState.GUARDED.value
