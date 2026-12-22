"""Score normalization helpers — all public session scores must land in [0, 100]."""

from __future__ import annotations

from typing import Any, Mapping, Optional, Union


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
    allow_none_keys: frozenset[str] = frozenset(),
) -> dict[str, Optional[float]]:
    """Return a new dict with known keys clamped/coerced to 0–100."""
    out: dict[str, Optional[float]] = {}
    if not scores:
        return {k: (None if k in allow_none_keys else 50.0) for k in keys}
    for k in keys:
        raw = scores.get(k)
        if raw is None and k in allow_none_keys:
            out[k] = None
        else:
            out[k] = coerce_dimension_to_0_100(raw)
    return out


def compute_weighted_overall(
    *,
    tonality: float,
    pacing: float,
    talk_listen_ratio: float,
    objection_handling: Optional[float] = None,
    filler_words: Optional[float] = None,
) -> float:
    """Deterministic weighted overall strictly over active (scored) dimensions.

    When `objection_handling` is None (no objections occurred on the call), its weight
    is excluded from the denominator so the rep is never given free or penalized
    points on objections they did not perform.
    """
    weighted_terms: list[tuple[float, float]] = [
        (float(tonality), 0.25),
        (float(pacing), 0.20),
        (float(talk_listen_ratio), 0.15 if filler_words is not None else 0.25),
    ]
    if objection_handling is not None:
        weighted_terms.append((float(objection_handling), 0.30))
    if filler_words is not None:
        weighted_terms.append((float(filler_words), 0.10))

    total_weight = sum(w for _, w in weighted_terms)
    if total_weight <= 0:
        return 0.0
    raw = sum(val * w for val, w in weighted_terms) / total_weight
    return max(0.0, min(100.0, round(raw, 1)))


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


def _coerce_overcome_flag(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        return value.strip().lower() in {"1", "true", "yes", "y", "handled", "overcome", "won"}
    return False


def normalize_objections(raw: Optional[Union[Mapping[str, Any], list]]) -> dict[str, Any]:
    """
    Normalize objection analysis so UI % handled matches detail rows.

    LLMs often set overcome=true on details but leave total_overcome at 0.
    Always recompute totals from details when details exist.
    """
    if raw is None:
        return {"total_raised": 0, "total_overcome": 0, "details": []}

    if isinstance(raw, list):
        details_in = raw
        base: dict[str, Any] = {}
    elif isinstance(raw, Mapping):
        base = dict(raw)
        details_in = raw.get("details") or []
    else:
        return {"total_raised": 0, "total_overcome": 0, "details": []}

    details: list[dict[str, Any]] = []
    if isinstance(details_in, list):
        for item in details_in:
            if not isinstance(item, Mapping):
                continue
            obj_text = str(item.get("objection") or "").strip()
            if not obj_text:
                continue
            row = dict(item)
            row["objection"] = obj_text
            if "overcome" not in row and "handled" in row:
                row["overcome"] = _coerce_overcome_flag(row.get("handled"))
            else:
                row["overcome"] = _coerce_overcome_flag(row.get("overcome"))
            details.append(row)

    if details:
        total_raised = len(details)
        total_overcome = sum(1 for d in details if d.get("overcome"))
    else:
        # Strict: without concrete objection detail rows, treat as 0 objections raised.
        total_raised = 0
        total_overcome = 0

    return {
        **base,
        "total_raised": total_raised,
        "total_overcome": total_overcome,
        "details": details,
    }


def objection_handling_from_details(
    objections: Mapping[str, Any] | None,
    *,
    fallback: Optional[float] = None,
) -> Optional[float]:
    """
    Strictly derive an objection-handling score from actual raised/overcome details.
    Returns None when zero objections were raised (not applicable).
    """
    if not objections:
        return fallback
    details = objections.get("details") if isinstance(objections, Mapping) else None
    if not isinstance(details, list) or not details:
        return fallback
    raised = len(details)
    if raised <= 0:
        return fallback
    overcome = sum(1 for d in details if isinstance(d, Mapping) and d.get("overcome"))
    ratio = overcome / raised
    # Strict: 0% overcome starts at 15 (no generous 35 floor); scales linearly to 100 at 100% overcome.
    return coerce_dimension_to_0_100(15.0 + (ratio * 85.0))
