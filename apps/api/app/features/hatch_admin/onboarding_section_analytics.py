"""Computed DNA / onboarding analytics rows and summary (ported from frontend)."""

from __future__ import annotations

from typing import Any, Optional

from app.features.hatch_admin.admin_analytics_schemas import (
    DnaAreaHealth,
    DnaAreaRowResponse,
    DnaGapRowResponse,
    DnaSummaryResponse,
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
