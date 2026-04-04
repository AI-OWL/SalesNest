"""Normalize OCEAN / Big Five trait scores to 0–100 for APIs and voice."""

from __future__ import annotations

import math
from typing import Any, Mapping


def normalize_ocean_score(raw: float) -> float:
    """
    Map a raw trait value to 0–100 (one decimal).

    - Values in [0, 1] are treated as fractions and scaled to percent once.
    - Values already in (1, 100] are kept (typical 0–100 scale).
    - Values > 100 are treated as erroneous double-scaling (e.g. 1200) and
      divided by 100 until in range.
    """
    try:
        x = float(raw)
    except (TypeError, ValueError):
        return 55.0
    if math.isnan(x) or math.isinf(x):
        return 55.0
    if 0.0 <= x <= 1.0:
        x *= 100.0
    while x > 100.0:
        x /= 100.0
    x = max(0.0, min(100.0, x))
    return round(x, 1)


def normalize_big5_traits_dict(
    traits: Mapping[str, Any] | None,
) -> dict[str, float] | None:
    """Return a copy of big5_traits with each value normalized to 0–100, or None."""
    if not traits:
        return None
    out: dict[str, float] = {}
    for k, v in traits.items():
        if v is None:
            continue
        try:
            out[str(k)] = normalize_ocean_score(float(v))
        except (TypeError, ValueError):
            continue
    return out or None
