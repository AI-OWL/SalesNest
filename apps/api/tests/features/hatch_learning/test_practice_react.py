from app.features.hatch_learning.practice_react import (
    PRACTICE_REACT_SYSTEM,
    _cache_get,
    _cache_key,
    _cache_set,
    situation_fallback,
)
from app.prompts.hatch.tutor.render import practice_react_system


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
    assert (
        "best in class" in first["guide"].lower()
        or "best in class" in first["reaction"].lower()
        or "weak default" in first["guide"].lower()
    )
    assert "getting in the way" in hit["guide"].lower() or "buyer" in hit["guide"].lower()


def test_practice_react_system_is_byte_identical_across_calls():
    a = practice_react_system()
    b = practice_react_system()
    assert a == b
    assert a == PRACTICE_REACT_SYSTEM
    assert "THIS_SCREEN" in a


def test_practice_react_cache_roundtrip():
    key = _cache_key(
        block_id="blk-1",
        block_type="checkpoint_fill_blank",
        outcome="wrong",
        attempt=1,
        choice="  We Are The Best  ",
    )
    same = _cache_key(
        block_id="blk-1",
        block_type="checkpoint_fill_blank",
        outcome="wrong",
        attempt=1,
        choice="we are the best",
    )
    assert key == same
    _cache_set(key, {"reaction": "Not that.", "guide": "Name their world first."})
    hit = _cache_get(key)
    assert hit == {"reaction": "Not that.", "guide": "Name their world first."}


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
    assert (
        "best in class" in first["guide"].lower()
        or "best in class" in first["reaction"].lower()
        or "weak default" in first["guide"].lower()
    )
    assert "getting in the way" in hit["guide"].lower() or "buyer" in hit["guide"].lower()
