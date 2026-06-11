"""Score normalization helpers — all public session scores must land in [0, 100]."""

from __future__ import annotations

from typing import Any, Mapping, Optional


def normalize_score(raw_value: float, min_possible: float, max_possible: float) -> float:
    """
    Normalize any raw score to 0–100 range.
    Clamp to [0, 100] — never return negative or >100.
    """
    if max_possible == min_possible:
        return 50.0
    normalized = ((raw_value - min_possible) / (max_possible - min_possible)) * 100.0
    return max(0.0, min(100.0, round(normalized, 1)))


def coerce_dimension_to_0_100(value: Any) -> float:
    """
    Coerce a single dimension from LLM/heuristics into 0–100.

    Handles common malformation patterns (0–1 scale, 0–1000 typos) without changing
    the intended API field names.
    """
    try:
        x = float(value)
    except (TypeError, ValueError):
        return 50.0
    if x != x:  # NaN
        return 50.0

    if 0.0 <= x <= 1.0:
        return max(0.0, min(100.0, round(x * 100.0, 1)))
    if 0.0 < x <= 100.0:
        return max(0.0, min(100.0, round(x, 1)))
    # Likely scaled incorrectly
    if x <= 1000.0:
        return max(0.0, min(100.0, round(x / 10.0, 1)))
    return max(0.0, min(100.0, round(x / 100.0, 1)))


def sanitize_score_dict(
    scores: Optional[Mapping[str, Any]],
    *,
    keys: tuple[str, ...] = (
        "tonality",
        "pacing",
        "objection_handling",
        "talk_listen_ratio",
        "overall",
    ),
) -> dict[str, float]:
    """Return a new dict with known keys clamped/coerced to 0–100."""
    out: dict[str, float] = {}
    if not scores:
        return {k: 50.0 for k in keys}
    for k in keys:
        out[k] = coerce_dimension_to_0_100(scores.get(k))
    return out


def sanitize_audio_scores(scores: Optional[Mapping[str, Any]]) -> dict[str, float]:
    """Normalize audio analyzer score block."""
    if not scores:
        return {}
    out: dict[str, float] = {}
    for k in (
        "vocal_confidence",
        "energy_enthusiasm",
        "speaking_pace",
        "filler_words",
        "pause_quality",
        "overall_vocal",
    ):
        if k in scores and scores.get(k) is not None:
            out[k] = coerce_dimension_to_0_100(scores[k])
    return out
