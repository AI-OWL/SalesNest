from app.features.hatch_learning.practice_react import situation_fallback


def test_situation_fallback_changes_with_attempt_and_choice():
    first = situation_fallback(
        outcome="wrong",
        instruction="Pick the buyer-first opener.",
        attempt=1,
        choice="We are the best in class.",
    )
    second = situation_fallback(
        outcome="wrong",
        instruction="Pick the buyer-first opener.",
        attempt=2,
        choice="We are the best in class.",
    )
    hit = situation_fallback(
        outcome="correct",
        instruction="Pick the buyer-first opener.",
        attempt=1,
        choice="What has been getting in the way lately?",
    )
    assert first["guide"] != second["guide"]
    assert "best in class" in first["guide"].lower() or "best in class" in first["reaction"].lower() or "weak default" in first["guide"].lower()
    assert "getting in the way" in hit["guide"].lower() or "buyer" in hit["guide"].lower()
