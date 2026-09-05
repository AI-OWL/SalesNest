"""Computed DNA / onboarding analytics rows and summary (ported from frontend)."""

from __future__ import annotations

from typing import Any, Optional

from app.features.hatch_admin.admin_analytics_schemas import (
    DnaAreaHealth,
    DnaAreaRowResponse,
    DnaGapRowResponse,
    DnaHealthBucket,
    DnaSummaryResponse,
    OnboardingDurationBucket,
    OnboardingTimingResponse,
)

DNA_GAP_THRESHOLD = 80

DNA_AREA_ORDER: list[str] = [
    "product",
    "objections",
    "icp",
    "competitors",
    "pricing",
]

DNA_AREA_LABELS: dict[str, str] = {
    "product": "Product",
    "objections": "Objections",
    "icp": "ICP",
    "competitors": "Competitors",
    "pricing": "Pricing",
}


def score_health(score: int) -> DnaAreaHealth:
    if score >= DNA_GAP_THRESHOLD:
        return "strong"
    if score >= 60:
        return "solid"
    return "gap"


def build_area_rows(gaps: Optional[dict[str, Any]]) -> list[DnaAreaRowResponse]:
    scores = (gaps or {}).get("health_scores") or {}
    rows: list[DnaAreaRowResponse] = []
    for key in DNA_AREA_ORDER:
        score = round(float(scores.get(key) or 0)) if scores else 0
        health = score_health(score)
        rows.append(
            DnaAreaRowResponse(
                key=key,
                label=DNA_AREA_LABELS[key],
                score=score,
                health=health,
                on_track=score >= DNA_GAP_THRESHOLD,
            )
        )
    return rows


def build_gap_rows(gaps: Optional[dict[str, Any]]) -> list[DnaGapRowResponse]:
    items = (gaps or {}).get("gaps") or []
    rows: list[DnaGapRowResponse] = []
    for g in items:
        score = int(g.get("score") or 0)
        rows.append(
            DnaGapRowResponse(
                dimension=str(g.get("dimension") or ""),
                label=str(g.get("label") or ""),
                score=score,
                weight_pct=int(g.get("weight_pct") or 0),
                potential_gain=int(g.get("potential_gain") or 0),
                missing=list(g.get("missing") or []),
                health=score_health(score),
            )
        )
    rows.sort(key=lambda r: (r.score, -r.potential_gain))
    return rows


def build_dna_summary(
    gaps: Optional[dict[str, Any]],
    readiness: Optional[dict[str, Any]],
) -> DnaSummaryResponse:
    areas = build_area_rows(gaps)
    gap_items = build_gap_rows(gaps)
    overall_pct = round(float((gaps or {}).get("overall") or (readiness or {}).get("dna_pct") or 0))
    on_track_count = sum(1 for a in areas if a.on_track)
    below = sorted(areas, key=lambda a: a.score)
    worst_area = next((a for a in below if a.score < DNA_GAP_THRESHOLD), None)
    if worst_area is None and below:
        worst_area = below[0]

    thresholds = (readiness or {}).get("thresholds") or {}

    return DnaSummaryResponse(
        overall_pct=overall_pct,
        remaining_gain=int((gaps or {}).get("remaining") or 0),
        gap_count=len(gap_items) or sum(1 for a in areas if not a.on_track),
        on_track_count=on_track_count,
        org_ready=bool((readiness or {}).get("ready")),
        has_published_course=bool((readiness or {}).get("has_published_course")),
        published_course_count=int((readiness or {}).get("published_course_count") or 0),
        dna_threshold=int(thresholds.get("dna_pct_min") or 80),
        has_gaps=bool(gaps),
        coach_tips=list((gaps or {}).get("coach_tips") or []),
        worst_area=worst_area,
    )


_SCORE_BANDS: list[tuple[str, int, int]] = [
    ("0–39", 0, 39),
    ("40–59", 40, 59),
    ("60–79", 60, 79),
    ("80–100", 80, 100),
]


def build_dna_health_distribution(areas: list[DnaAreaRowResponse]) -> list[DnaHealthBucket]:
    """Histogram of this org's DNA area scores (not cross-org)."""
    counts = {label: 0 for label, _, _ in _SCORE_BANDS}
    for area in areas:
        score = max(0, min(100, int(area.score or 0)))
        for label, lo, hi in _SCORE_BANDS:
            if lo <= score <= hi:
                counts[label] += 1
                break
    return [DnaHealthBucket(label=label, count=counts[label]) for label, _, _ in _SCORE_BANDS]


def build_peer_org_dna_distribution(overall_scores: list[int]) -> list[DnaHealthBucket]:
    """Bucket overall DNA % across orgs (platform / multi-org views)."""
    counts = {label: 0 for label, _, _ in _SCORE_BANDS}
    for raw in overall_scores:
        score = max(0, min(100, int(raw or 0)))
        for label, lo, hi in _SCORE_BANDS:
            if lo <= score <= hi:
                counts[label] += 1
                break
    return [DnaHealthBucket(label=label, count=counts[label]) for label, _, _ in _SCORE_BANDS]


_DURATION_BANDS: list[tuple[str, int, Optional[int]]] = [
    ("0–1d", 0, 1),
    ("2–7d", 2, 7),
    ("8–14d", 8, 14),
    ("15–30d", 15, 30),
    ("31d+", 31, None),
]


def _bucket_days(days: int) -> str:
    for label, lo, hi in _DURATION_BANDS:
        if hi is None:
            if days >= lo:
                return label
        elif lo <= days <= hi:
            return label
    return "31d+"


def build_onboarding_timing(
    *,
    current_org_days: Optional[int],
    current_org_completed: bool,
    current_org_status: str,
    completed_durations_days: list[int],
    scope: str = "current_org",
) -> OnboardingTimingResponse:
    counts = {label: 0 for label, _, _ in _DURATION_BANDS}
    for d in completed_durations_days:
        counts[_bucket_days(max(0, int(d)))] += 1
    sample = list(completed_durations_days)
    median: Optional[float] = None
    if sample:
        sample.sort()
        mid = len(sample) // 2
        if len(sample) % 2:
            median = float(sample[mid])
        else:
            median = round((sample[mid - 1] + sample[mid]) / 2.0, 1)
    return OnboardingTimingResponse(
        current_org_days=current_org_days,
        current_org_completed=current_org_completed,
        current_org_status=current_org_status,
        median_days=median,
        sample_size=len(sample),
        distribution=[
            OnboardingDurationBucket(label=label, count=counts[label])
            for label, _, _ in _DURATION_BANDS
        ],
        scope=scope,
    )
