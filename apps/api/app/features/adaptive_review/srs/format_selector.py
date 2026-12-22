"""Choose question format from memory strength; avoid repeats."""

from __future__ import annotations

from typing import Optional, Sequence

from .config import format_family

RECOGNITION = ("mcq_single", "mcq_multi", "true_false", "match_pairs")
ASSISTED = ("fill_blank", "word_bank", "order_steps")
FREE_RECALL = ("short_text",)
APPLICATION = ("scenario_choice", "spot_the_mistake")
SYNTHESIS = ("scenario_open", "explain_in_own_words")


def select_format(
    *,
    p_recall: float,
    lapses: int,
    streak: int,
    status: str = "learning",
    last_format: Optional[str] = None,
    available: Optional[Sequence[str]] = None,
    force_easier: bool = False,
) -> str:
    """Pick a format; never reuse `last_format` when alternatives exist."""
    if force_easier or status == "relearning" or p_recall < 0.5 or lapses >= 2:
        pool: tuple[str, ...] = RECOGNITION + ASSISTED
    elif p_recall <= 0.8:
        pool = ASSISTED + FREE_RECALL
    elif streak >= 2:
        pool = APPLICATION + SYNTHESIS
    else:
        pool = ASSISTED + FREE_RECALL + APPLICATION

    if available:
        avail_set = set(available)
        filtered = tuple(f for f in pool if f in avail_set)
        if not filtered:
            filtered = tuple(f for f in available)
        pool = filtered or ("mcq_single",)

    candidates = [f for f in pool if f != last_format]
    if not candidates:
        candidates = list(pool)
    # Prefer staying in family diversity: rotate by simple hash of inputs
    idx = (int(p_recall * 100) + lapses + streak) % len(candidates)
    return candidates[idx]


def different_format(
    previous: str,
    *,
    available: Optional[Sequence[str]] = None,
    prefer_easier: bool = True,
) -> str:
    """Always switch format after a wrong answer."""
    family = format_family(previous)
    if prefer_easier:
        order = RECOGNITION + ASSISTED + FREE_RECALL + APPLICATION + SYNTHESIS
    else:
        order = APPLICATION + SYNTHESIS + FREE_RECALL + ASSISTED + RECOGNITION
    pool = [f for f in order if f != previous]
    if available:
        pool = [f for f in pool if f in set(available)] or [f for f in available if f != previous]
    if not pool:
        # Fall back to any other recognition format
        pool = [f for f in RECOGNITION if f != previous] or ["true_false"]
    # Prefer a different family when possible
    cross = [f for f in pool if format_family(f) != family]
    return (cross or pool)[0]
