"""Dimension score extraction for team coaching analytics."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

DIMENSION_KEYS = (
    "discovery",
    "talk_listen",
    "objection_handling",
    "pitch_clarity",
    "closing",
    "filler_words",
)

LEGACY_MAP = {
    "discovery": "discovery",
    "rapport": "talk_listen",
    "talk_listen": "talk_listen",
    "objection_handling": "objection_handling",
    "clarity": "pitch_clarity",
    "pitch_clarity": "pitch_clarity",
    "closing": "closing",
    "filler_words": "filler_words",
}

TEAM_CONTEXT_KEYS = ("discovery", "objection_handling", "closing")


def _normalize_score(raw: Any) -> Optional[int]:
    try:
        score = float(raw)
    except (TypeError, ValueError):
        return None
    if score <= 10:
        score *= 10
    return max(0, min(100, round(score)))


def dimension_scores_from_analysis(ai_analysis: Optional[dict]) -> Dict[str, int]:
    if not ai_analysis or not isinstance(ai_analysis, dict):
        return {}
    rep = ai_analysis.get("rep_coaching")
    if not isinstance(rep, dict):
        rep = ai_analysis
    dims = rep.get("dimension_scores")
    if not isinstance(dims, list):
        return {}
    out: Dict[str, int] = {}
    for item in dims:
        if not isinstance(item, dict):
            continue
        raw_key = str(item.get("key") or "").strip().lower()
        key = LEGACY_MAP.get(raw_key)
        if not key:
            continue
        score = _normalize_score(item.get("score"))
        if score is not None:
            out[key] = score
    return out


def average_scores(rows: List[dict], *, key: str) -> Optional[float]:
    values: List[int] = []
    for row in rows:
        scores = dimension_scores_from_analysis(row.get("ai_analysis"))
        if key in scores:
            values.append(scores[key])
    if not values:
        return None
    return round(sum(values) / len(values), 1)
