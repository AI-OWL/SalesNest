"""Unit + property tests for SRS scheduler math."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from app.features.adaptive_review.srs.config import SrsConfig, format_weight
from app.features.adaptive_review.srs.scheduler import (
    ItemMemoryState,
    ReviewOutcome,
    clamp,
    is_due,
    next_due_from_half_life,
    p_recall,
    update_memory,
)

NOW = datetime(2026, 6, 1, 12, 0, tzinfo=timezone.utc)
CFG = SrsConfig()


def fresh_state(**kwargs) -> ItemMemoryState:
    base = ItemMemoryState(
        half_life_hours=24.0,
        last_reviewed_at=NOW - timedelta(hours=12),
        next_due_at=NOW,
        status="learning",
    )
    return ItemMemoryState(**{**base.__dict__, **kwargs})


def test_p_recall_at_one_half_life_is_half() -> None:
    last = NOW - timedelta(hours=24)
    assert p_recall(now=NOW, last_reviewed_at=last, half_life_hours=24.0) == pytest.approx(0.5)


def test_p_recall_never_reviewed_is_zero() -> None:
    assert p_recall(now=NOW, last_reviewed_at=None, half_life_hours=24.0) == 0.0


def test_correct_increases_half_life() -> None:
    prev = fresh_state()
    nxt = update_memory(
        prev,
        ReviewOutcome(correct=True, format="mcq_single", response_ms=2000),
        now=NOW,
        cfg=CFG,
    )
    assert nxt.half_life_hours > prev.half_life_hours
    assert nxt.streak == prev.streak + 1
    assert nxt.correct_count == prev.correct_count + 1
    assert nxt.next_due_at is not None and nxt.next_due_at > NOW


def test_wrong_decreases_half_life_and_resets_streak() -> None:
    prev = fresh_state(half_life_hours=48.0, streak=3)
    nxt = update_memory(
        prev,
        ReviewOutcome(correct=False, format="short_text", response_ms=5000),
        now=NOW,
        cfg=CFG,
    )
    assert nxt.half_life_hours == pytest.approx(max(4.0, 48.0 * 0.4))
    assert nxt.streak == 0
    assert nxt.lapses == prev.lapses + 1
    assert nxt.status == "relearning"
    assert nxt.next_due_at == NOW + timedelta(minutes=CFG.wrong_requeue_minutes)


def test_half_life_capped() -> None:
    prev = fresh_state(half_life_hours=CFG.max_half_life_hours - 1)
    nxt = prev
    for _ in range(20):
        nxt = update_memory(
            nxt,
            ReviewOutcome(correct=True, format="scenario_open", response_ms=900),
            now=NOW,
            cfg=CFG,
        )
    assert nxt.half_life_hours <= CFG.max_half_life_hours


def test_partial_credit_between_wrong_and_correct() -> None:
    prev = fresh_state(half_life_hours=40.0)
    wrong = update_memory(
        prev,
        ReviewOutcome(correct=False, format="short_text", response_ms=3000, score=0.0),
        now=NOW,
        cfg=CFG,
    )
    partial = update_memory(
        prev,
        ReviewOutcome(correct=True, format="short_text", response_ms=3000, score=0.5),
        now=NOW,
        cfg=CFG,
    )
    full = update_memory(
        prev,
        ReviewOutcome(correct=True, format="short_text", response_ms=3000, score=1.0),
        now=NOW,
        cfg=CFG,
    )
    assert wrong.half_life_hours < partial.half_life_hours < full.half_life_hours


def test_hint_penalty_slows_growth() -> None:
    prev = fresh_state()
    no_hint = update_memory(
        prev,
        ReviewOutcome(correct=True, format="fill_blank", response_ms=3000, hint_used=False),
        now=NOW,
        cfg=CFG,
    )
    hinted = update_memory(
        prev,
        ReviewOutcome(correct=True, format="fill_blank", response_ms=3000, hint_used=True),
        now=NOW,
        cfg=CFG,
    )
    assert hinted.half_life_hours < no_hint.half_life_hours


def test_immediate_retry_half_growth() -> None:
    prev = fresh_state()
    full = update_memory(
        prev,
        ReviewOutcome(correct=True, format="mcq_single", response_ms=2000, immediate_retry=False),
        now=NOW,
        cfg=CFG,
    )
    half = update_memory(
        prev,
        ReviewOutcome(correct=True, format="mcq_single", response_ms=2000, immediate_retry=True),
        now=NOW,
        cfg=CFG,
    )
    assert half.half_life_hours < full.half_life_hours


def test_mastered_requires_half_life_streak_and_no_recent_lapses() -> None:
    prev = fresh_state(
        half_life_hours=CFG.mastered_half_life_hours,
        streak=CFG.mastered_min_streak - 1,
        recent_lapses_60d=0,
        status="review",
    )
    nxt = update_memory(
        prev,
        ReviewOutcome(correct=True, format="scenario_open", response_ms=1000),
        now=NOW,
        cfg=CFG,
    )
    assert nxt.status == "mastered"


def test_next_due_formula() -> None:
    due = next_due_from_half_life(
        last_reviewed_at=NOW, half_life_hours=24.0, target_recall=0.80
    )
    # 24 * log2(1/0.8) ≈ 7.73 hours
    expected_hours = 24.0 * __import__("math").log2(1 / 0.80)
    assert abs((due - NOW).total_seconds() / 3600.0 - expected_hours) < 1e-6


def test_is_due_by_p_recall() -> None:
    st = fresh_state(
        last_reviewed_at=NOW - timedelta(hours=100),
        half_life_hours=24.0,
        next_due_at=NOW + timedelta(days=10),
    )
    assert is_due(st, now=NOW, cfg=CFG) is True


def test_format_weights_ordered() -> None:
    assert format_weight("mcq_single") < format_weight("fill_blank")
    assert format_weight("fill_blank") < format_weight("short_text")
    assert format_weight("short_text") < format_weight("scenario_open")


@given(
    half=st.floats(min_value=4.0, max_value=24.0 * 365.0, allow_nan=False, allow_infinity=False),
    correct=st.booleans(),
    response_ms=st.integers(min_value=0, max_value=120_000),
    hint=st.booleans(),
    score=st.floats(min_value=0.0, max_value=1.0, allow_nan=False, allow_infinity=False),
)
@settings(max_examples=80, deadline=None)
def test_invariants_half_life_bounds(
    half: float, correct: bool, response_ms: int, hint: bool, score: float
) -> None:
    prev = fresh_state(half_life_hours=half)
    nxt = update_memory(
        prev,
        ReviewOutcome(
            correct=correct,
            format="short_text",
            response_ms=response_ms,
            hint_used=hint,
            score=score,
        ),
        now=NOW,
        cfg=CFG,
    )
    assert nxt.half_life_hours > 0
    assert nxt.half_life_hours >= CFG.min_half_life_hours - 1e-9
    assert nxt.half_life_hours <= CFG.max_half_life_hours + 1e-9
    # Fully wrong answers must never grow half-life.
    if score == 0.0:
        assert nxt.half_life_hours <= half + 1e-9
    # Counts stay non-negative.
    assert nxt.correct_count >= 0 and nxt.wrong_count >= 0 and nxt.lapses >= 0


@given(
    half=st.floats(min_value=4.0, max_value=1000.0, allow_nan=False, allow_infinity=False),
    elapsed=st.floats(min_value=0.0, max_value=10_000.0, allow_nan=False, allow_infinity=False),
)
@settings(max_examples=50, deadline=None)
def test_p_recall_bounds(half: float, elapsed: float) -> None:
    last = NOW - timedelta(hours=elapsed)
    pr = p_recall(now=NOW, last_reviewed_at=last, half_life_hours=half)
    assert 0.0 <= pr <= 1.0 + 1e-9


def test_clamp() -> None:
    assert clamp(5, 1, 3) == 3
    assert clamp(0, 1, 3) == 1
    assert clamp(2, 1, 3) == 2
