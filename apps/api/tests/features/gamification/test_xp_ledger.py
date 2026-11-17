from app.features.gamification.xp_ledger import (
    resolve_xp_total,
    xp_from_hatch_module_pass,
    xp_from_objections_overcome,
    xp_from_overall_score,
)


def test_xp_from_overall_score_matches_award_curve():
    assert xp_from_overall_score(100) == 75
    assert xp_from_overall_score(0) == 0
    assert xp_from_overall_score(200) == 150
    assert xp_from_overall_score(None) == 0


def test_xp_from_objections_overcome_rewards_progression():
    assert xp_from_objections_overcome(0) == 0
    assert xp_from_objections_overcome(1) == 15
    assert xp_from_objections_overcome(2) == 30
    assert xp_from_objections_overcome(5) == 45  # capped
    assert xp_from_objections_overcome(None) == 0


def test_resolve_xp_never_drops_a_known_total():
    assert resolve_xp_total(ledger=0, persisted=1240, from_scores=0) == 1240
    assert resolve_xp_total(ledger=0, persisted=0, from_scores=900) == 900
    assert resolve_xp_total(ledger=1100, persisted=1000, from_scores=800) == 1100
    assert resolve_xp_total(ledger=0, persisted=0, from_scores=0) == 0


def test_resolve_xp_reconstructs_from_scored_sessions_even_if_ledger_empty():
    # 27 sessions at avg 25 ≈ 506 XP; never lose a higher persisted total.
    reconstructed = 27 * xp_from_overall_score(25)
    assert reconstructed == 27 * 19
    assert resolve_xp_total(ledger=0, persisted=0, from_scores=reconstructed) == reconstructed
    assert resolve_xp_total(ledger=0, persisted=1320, from_scores=reconstructed) == 1320


def test_xp_from_hatch_module_pass_scales_by_difficulty_and_score():
    assert xp_from_hatch_module_pass(difficulty="beginner") == 100
    assert xp_from_hatch_module_pass(difficulty="intermediate") == 115
    assert xp_from_hatch_module_pass(difficulty="advanced") == 130
    assert xp_from_hatch_module_pass(difficulty="beginner", module_score=80) == 100
    assert xp_from_hatch_module_pass(difficulty="intermediate", module_score=100) == 140
    assert xp_from_hatch_module_pass(difficulty=None) == 115
