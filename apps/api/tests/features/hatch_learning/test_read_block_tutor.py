from app.features.hatch_learning.read_block_tutor import (
    TUTOR_CHAT_MODEL,
    _gen_cache_get,
    _gen_cache_key,
    _gen_cache_set,
    _normalize_question,
)
from app.prompts.hatch.tutor.render import tutor_chat_generation, tutor_chat_system


def test_tutor_chat_uses_fast_completion_tier():
    assert TUTOR_CHAT_MODEL == "gpt-4o-mini"


def test_generation_cache_key_normalizes_question():
    a = _gen_cache_key(
        block_id="blk-1",
        question="  Why does this matter?  ",
        request_type="WHY_OR_HOW",
    )
    b = _gen_cache_key(
        block_id="blk-1",
        question="why does this matter?",
        request_type="WHY_OR_HOW",
    )
    assert a == b
    assert a == ("blk-1", "why does this matter?", "WHY_OR_HOW")
    assert _normalize_question("  Why  Does   This  ") == "why does this"


def test_generation_cache_skips_empty_block():
    assert _gen_cache_key(block_id="", question="why?", request_type="WHY_OR_HOW") is None


def test_generation_cache_roundtrip():
    key = _gen_cache_key(
        block_id="blk-9",
        question="Give another example",
        request_type="DIFFERENT_EXAMPLE",
    )
    assert key is not None
    _gen_cache_set(key, "Try this buyer-facing line instead.")
    assert _gen_cache_get(key) == "Try this buyer-facing line instead."


def test_tutor_chat_prompts_frozen_for_prefix_cache():
    from app.features.hatch_learning.read_block_tutor import GENERATION_SYSTEM, TUTOR_SYSTEM

    assert tutor_chat_system() == TUTOR_SYSTEM
    assert tutor_chat_generation() == GENERATION_SYSTEM
