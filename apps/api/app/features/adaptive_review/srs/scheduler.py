"""Pure half-life SRS updates (I/O-free)."""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
from typing import Optional

from .config import SrsConfig, format_weight, get_srs_config


def _utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def hours_between(earlier: datetime, later: datetime) -> float:
    a = _utc(earlier)
    b = _utc(later)
    return max(0.0, (b - a).total_seconds() / 3600.0)


def clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def p_recall(
    *,
    now: datetime,
    last_reviewed_at: Optional[datetime],
    half_life_hours: float,
) -> float:
    """Exponential forgetting: 2 ** (-elapsed / half_life)."""
    if last_reviewed_at is None:
        return 0.0
    if half_life_hours <= 0:
        return 0.0
    elapsed = hours_between(last_reviewed_at, now)
    return float(2.0 ** (-elapsed / half_life_hours))


def next_due_from_half_life(
    *,
    last_reviewed_at: datetime,
    half_life_hours: float,
    target_recall: float,
) -> datetime:
    """next_due = last + half_life * log2(1 / TARGET_RECALL)."""
    target = clamp(target_recall, 0.01, 0.99)
    interval_hours = half_life_hours * math.log2(1.0 / target)
    return _utc(last_reviewed_at) + timedelta(hours=interval_hours)


@dataclass(frozen=True)
class ItemMemoryState:
    half_life_hours: float
    last_reviewed_at: Optional[datetime]
    next_due_at: Optional[datetime]
    correct_count: int = 0
    wrong_count: int = 0
    streak: int = 0
    lapses: int = 0
    avg_response_ms: Optional[int] = None
    status: str = "new"
    algo_version: int = 1
    # Lapses observed inside the mastered window (caller may track separately;
    # for purity we use `lapses` as total and optional recent_lapses override).
    recent_lapses_60d: int = 0


@dataclass(frozen=True)
class ReviewOutcome:
    correct: bool
    format: str
    response_ms: int
    hint_used: bool = False
    confidence: Optional[int] = None  # 1–3 optional
    score: Optional[float] = None  # 0–1 partial credit; None → binary from correct
    immediate_retry: bool = False  # same-session retry after wrong


def _partial_multiplier(score: float, wrong_m: float, correct_growth: float) -> float:
    """Interpolate between wrong and correct multipliers using score in [0,1]."""
    s = clamp(score, 0.0, 1.0)
    return wrong_m + (correct_growth - wrong_m) * s


def _growth(
    *,
    format_name: str,
    response_ms: int,
    avg_response_ms: Optional[int],
    hint_used: bool,
    cfg: SrsConfig,
    immediate_retry: bool,
) -> float:
    fw = format_weight(format_name)
    speed = (
        cfg.speed_bonus if avg_response_ms is not None and response_ms < avg_response_ms else 0.0
    )
    hint = cfg.hint_penalty if hint_used else 0.0
    growth = clamp(
        cfg.growth_base + cfg.growth_format_coef * fw + speed - hint,
        cfg.growth_min,
        cfg.growth_max,
    )
    if immediate_retry:
        # Spec: immediate correct on retry counts at 50% growth → interpolate toward 1.0
        growth = 1.0 + (growth - 1.0) * cfg.immediate_retry_growth_factor
    return growth


def _running_avg_ms(prev: Optional[int], sample: int, n_prior: int) -> int:
    if prev is None or n_prior <= 0:
        return max(0, sample)
    return int(round((prev * n_prior + sample) / (n_prior + 1)))


def _resolve_status(
    state: ItemMemoryState,
    *,
    half_life: float,
    streak: int,
    recent_lapses: int,
    cfg: SrsConfig,
    was_wrong: bool,
) -> str:
    if was_wrong:
        return "relearning"
    if (
        half_life >= cfg.mastered_half_life_hours
        and streak >= cfg.mastered_min_streak
        and recent_lapses == 0
    ):
        return "mastered"
    if state.status in ("new",) and streak == 0 and state.correct_count + state.wrong_count == 0:
        return "learning"
    if state.status == "relearning" and not was_wrong:
        return "review"
    if state.status == "new":
        return "learning"
    if state.status == "mastered":
        return "mastered"
    return "review" if state.status in ("learning", "review") else state.status


def update_memory(
    previous: ItemMemoryState,
    outcome: ReviewOutcome,
    *,
    now: Optional[datetime] = None,
    cfg: Optional[SrsConfig] = None,
) -> ItemMemoryState:
    """Apply one review outcome; returns a new state (immutable)."""
    cfg = cfg or get_srs_config()
    now = _utc(now or datetime.now(timezone.utc))

    score = outcome.score
    if score is None:
        score = 1.0 if outcome.correct else 0.0
    score = clamp(float(score), 0.0, 1.0)
    is_correct = score >= 0.5
    was_wrong = score < 0.5

    prior_reviews = previous.correct_count + previous.wrong_count
    half = previous.half_life_hours or cfg.initial_half_life_hours
    if previous.last_reviewed_at is None and previous.status == "new":
        half = cfg.initial_half_life_hours

    growth = _growth(
        format_name=outcome.format,
        response_ms=outcome.response_ms,
        avg_response_ms=previous.avg_response_ms,
        hint_used=outcome.hint_used,
        cfg=cfg,
        immediate_retry=outcome.immediate_retry and is_correct,
    )

    # Always interpolate half-life multiplier by score (partial credit).
    mult = _partial_multiplier(score, cfg.wrong_multiplier, growth)
    new_half = clamp(half * mult, cfg.min_half_life_hours, cfg.max_half_life_hours)

    if was_wrong:
        correct_count = previous.correct_count
        wrong_count = previous.wrong_count + 1
        streak = 0
        lapses = previous.lapses + 1
        recent_lapses = previous.recent_lapses_60d + 1
        next_due = now + timedelta(minutes=cfg.wrong_requeue_minutes)
    else:
        correct_count = previous.correct_count + 1
        wrong_count = previous.wrong_count
        streak = previous.streak + 1
        lapses = previous.lapses
        recent_lapses = previous.recent_lapses_60d
        next_due = next_due_from_half_life(
            last_reviewed_at=now,
            half_life_hours=new_half,
            target_recall=cfg.target_recall,
        )

    avg_ms = _running_avg_ms(previous.avg_response_ms, outcome.response_ms, prior_reviews)
    status = _resolve_status(
        previous,
        half_life=new_half,
        streak=streak,
        recent_lapses=recent_lapses,
        cfg=cfg,
        was_wrong=was_wrong,
    )

    return replace(
        previous,
        half_life_hours=new_half,
        last_reviewed_at=now,
        next_due_at=next_due,
        correct_count=correct_count,
        wrong_count=wrong_count,
        streak=streak,
        lapses=lapses,
        avg_response_ms=avg_ms,
        status=status,
        algo_version=cfg.algo_version,
        recent_lapses_60d=recent_lapses,
    )


def is_due(
    state: ItemMemoryState,
    *,
    now: Optional[datetime] = None,
    cfg: Optional[SrsConfig] = None,
) -> bool:
    cfg = cfg or get_srs_config()
    now = _utc(now or datetime.now(timezone.utc))
    if state.next_due_at is not None and _utc(state.next_due_at) <= now:
        return True
    return (
        p_recall(
            now=now,
            last_reviewed_at=state.last_reviewed_at,
            half_life_hours=state.half_life_hours,
        )
        < cfg.due_p_recall_threshold
    )
