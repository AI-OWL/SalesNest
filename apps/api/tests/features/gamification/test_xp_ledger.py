from app.features.gamification.xp_ledger import resolve_xp_total, xp_from_overall_score


def test_xp_from_overall_score_matches_award_curve():
    assert xp_from_overall_score(100) == 75
    assert xp_from_overall_score(0) == 0
    assert xp_from_overall_score(200) == 150
    assert xp_from_overall_score(None) == 0


def test_resolve_xp_never_drops_a_known_total():
    assert resolve_xp_total(ledger=0, persisted=1240, from_scores=0) == 1240
    assert resolve_xp_total(ledger=0, persisted=0, from_scores=900) == 900
    assert resolve_xp_total(ledger=1100, persisted=1000, from_scores=800) == 1100
    assert resolve_xp_total(ledger=0, persisted=0, from_scores=0) == 0
