"""Confidence scoring + threshold-based suppression/flagging (Part 3.3 / item 5)."""

from __future__ import annotations

from typing import Optional, Sequence

from app.ai_harness.types import ConfidenceBand, ConfidenceResult, OutputDisposition, SourceCitation

# Below SHOW_LOW: mark low-confidence. Below SUPPRESS: hide entirely.
DEFAULT_SHOW_THRESHOLD = 0.55
DEFAULT_SUPPRESS_THRESHOLD = 0.35


def band_for_score(
    score: float,
    *,
    show_threshold: float = DEFAULT_SHOW_THRESHOLD,
    suppress_threshold: float = DEFAULT_SUPPRESS_THRESHOLD,
) -> tuple[ConfidenceBand, OutputDisposition]:
    s = max(0.0, min(1.0, float(score)))
    if s < suppress_threshold:
        return ConfidenceBand.SUPPRESSED, OutputDisposition.SUPPRESS
    if s < show_threshold:
        return ConfidenceBand.LOW, OutputDisposition.SHOW_LOW_CONFIDENCE
    if s < 0.8:
        return ConfidenceBand.MEDIUM, OutputDisposition.SHOW
    return ConfidenceBand.HIGH, OutputDisposition.SHOW


def score_suggestion_confidence(
    *,
    citation_count: int = 0,
    citations: Optional[Sequence[SourceCitation]] = None,
    retrieval_hit: bool = False,
    signal_strength: float = 0.5,
    model_self_score: Optional[float] = None,
    show_threshold: float = DEFAULT_SHOW_THRESHOLD,
    suppress_threshold: float = DEFAULT_SUPPRESS_THRESHOLD,
) -> ConfidenceResult:
    """
    Deterministic confidence from grounding quality + signal strength.

    ``model_self_score`` may contribute but never overrides missing grounding.
    """
    cites = list(citations or [])
    n_cites = max(citation_count, len(cites))
    reasons: list[str] = []

    base = max(0.0, min(1.0, float(signal_strength)))
    if retrieval_hit or n_cites > 0:
        base = min(1.0, base + 0.15 + 0.05 * min(n_cites, 4))
        reasons.append(f"grounded_in_{n_cites}_sources" if n_cites else "retrieval_hit")
    else:
        base = min(base, 0.45)
        reasons.append("ungrounded_penalty")

    if model_self_score is not None:
        # Blend lightly; never let self-score inflate an ungrounded claim past medium
        blended = 0.7 * base + 0.3 * max(0.0, min(1.0, float(model_self_score)))
        if n_cites == 0 and not retrieval_hit:
            blended = min(blended, 0.5)
        base = blended
        reasons.append("model_self_score_blended")

    band, disposition = band_for_score(
        base, show_threshold=show_threshold, suppress_threshold=suppress_threshold
    )
    if disposition == OutputDisposition.SUPPRESS:
        reasons.append("below_suppress_threshold")
    elif disposition == OutputDisposition.SHOW_LOW_CONFIDENCE:
        reasons.append("below_show_threshold")

    return ConfidenceResult(
        score=round(base, 4),
        band=band,
        disposition=disposition,
        reasons=tuple(reasons),
    )


def apply_confidence_to_item(item: dict, confidence: ConfidenceResult) -> dict | None:
    """Attach confidence fields; return None when suppressed."""
    if confidence.disposition == OutputDisposition.SUPPRESS:
        return None
    out = dict(item)
    out["confidence"] = confidence.as_dict()
    out["is_low_confidence"] = confidence.disposition == OutputDisposition.SHOW_LOW_CONFIDENCE
    return out
