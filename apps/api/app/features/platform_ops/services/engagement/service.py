from __future__ import annotations

from typing import List, Optional
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.engagement import (
    AdoptionMatrixResponse,
    AdoptionMatrixRowOut,
    BenchmarkComparisonOut,
    BenchmarksResponse,
    CohortBenchmarkOut,
    EngagementOverviewOut,
    FeatureAdoptionOut,
    OrgEngagementListResponse,
    OrgEngagementOut,
)
from app.features.platform_ops.services.engagement import metrics, repository


async def list_org_engagement(
    db: AsyncSession,
    *,
    page: int = 1,
    limit: int = 20,
    search: Optional[str] = None,
    risk_level: Optional[str] = None,
    industry: Optional[str] = None,
    at_risk_only: bool = False,
) -> OrgEngagementListResponse:
    rows, total = await repository.fetch_org_engagement_rows(
        db,
        page=page,
        limit=limit if not (risk_level or at_risk_only) else 500,
        search=search,
        industry=industry,
    )

    items = [metrics.build_org_engagement(row) for row in rows]

    if risk_level:
        items = [item for item in items if item.risk_level == risk_level]
    if at_risk_only:
        items = [item for item in items if item.risk_level in ("at_risk", "critical")]

    if risk_level or at_risk_only:
        total = len(items)
        offset = (page - 1) * limit
        items = items[offset : offset + limit]

    return OrgEngagementListResponse(
        items=items,
        total=total,
        page=page,
        limit=limit,
    )


async def get_org_engagement(db: AsyncSession, org_id: UUID) -> Optional[OrgEngagementOut]:
    row = await repository.fetch_org_engagement_by_id(db, str(org_id))
    if not row:
        return None
    return metrics.build_org_engagement(row)


async def get_overview(db: AsyncSession) -> EngagementOverviewOut:
    rows, total = await repository.fetch_org_engagement_rows(db, page=1, limit=500)
    items = [metrics.build_org_engagement(row) for row in rows]

    if not items:
        return EngagementOverviewOut()

    at_risk = sum(1 for i in items if i.risk_level in ("at_risk", "critical"))
    healthy = sum(1 for i in items if i.risk_level == "healthy")
    active_rules = sum(len(i.at_risk_signals) for i in items)

    return EngagementOverviewOut(
        total_orgs=total,
        healthy_orgs=healthy,
        at_risk_orgs=at_risk,
        platform_dau=sum(i.activity.dau for i in items),
        platform_wau=sum(i.activity.wau for i in items),
        platform_mau=sum(i.activity.mau for i in items),
        avg_health_score=round(sum(i.health_score for i in items) / len(items)),
        avg_completion_rate_pct=round(
            sum(i.learning.completion_rate_pct for i in items) / len(items)
        ),
        active_at_risk_rules=active_rules,
    )


async def get_adoption_matrix(db: AsyncSession) -> AdoptionMatrixResponse:
    rows, _ = await repository.fetch_org_engagement_rows(db, page=1, limit=500)
    items: List[AdoptionMatrixRowOut] = []

    totals = {"library": 0, "analytics": 0, "integrations": 0, "coaching": 0}

    for row in rows:
        adoption = metrics.build_adoption(row)
        items.append(
            AdoptionMatrixRowOut(
                organization_id=row["organization_id"],
                organization_name=row["organization_name"],
                library=adoption.library,
                analytics=adoption.analytics,
                integrations=adoption.integrations,
                coaching=adoption.coaching,
                adoption_score=adoption.adoption_score,
            )
        )
        totals["library"] += int(adoption.library)
        totals["analytics"] += int(adoption.analytics)
        totals["integrations"] += int(adoption.integrations)
        totals["coaching"] += int(adoption.coaching)

    org_count = len(items) or 1
    return AdoptionMatrixResponse(
        items=items,
        totals=FeatureAdoptionOut(
            library=totals["library"] > 0,
            analytics=totals["analytics"] > 0,
            integrations=totals["integrations"] > 0,
            coaching=totals["coaching"] > 0,
            adoption_score=round(
                (
                    _pct(totals["library"], org_count)
                    + _pct(totals["analytics"], org_count)
                    + _pct(totals["integrations"], org_count)
                    + _pct(totals["coaching"], org_count)
                )
                / 4
            ),
            library_usage_count=totals["library"],
            analytics_sessions=totals["analytics"],
            integration_count=totals["integrations"],
            coaching_sessions=totals["coaching"],
        ),
    )


def _pct(numerator: int, denominator: int) -> int:
    if denominator <= 0:
        return 0
    return round((numerator / denominator) * 100)


async def get_benchmarks(db: AsyncSession) -> BenchmarksResponse:
    rows, _ = await repository.fetch_org_engagement_rows(db, page=1, limit=500)
    items = [metrics.build_org_engagement(row) for row in rows]

    cohorts_map: dict[str, list] = {}
    for item in items:
        segment = item.industry or "Unspecified"
        cohorts_map.setdefault(segment, []).append(item)

    cohorts: List[CohortBenchmarkOut] = []
    for segment, orgs in sorted(cohorts_map.items()):
        health_scores = sorted(o.health_score for o in orgs)
        mid = len(health_scores) // 2
        median = health_scores[mid] if health_scores else 0
        ttv_days = [
            o.time_to_first_session_days for o in orgs if o.time_to_first_session_days is not None
        ]
        avg_ttv = round(sum(ttv_days) / len(ttv_days)) if ttv_days else None

        cohorts.append(
            CohortBenchmarkOut(
                segment=segment,
                segment_type="industry",
                org_count=len(orgs),
                avg_health_score=round(sum(o.health_score for o in orgs) / len(orgs)),
                avg_wau_rate_pct=round(sum(o.activity.active_rate_pct for o in orgs) / len(orgs)),
                avg_completion_rate_pct=round(
                    sum(o.learning.completion_rate_pct for o in orgs) / len(orgs)
                ),
                avg_time_to_value_days=avg_ttv,
                median_health_score=median,
            )
        )

    comparisons: List[BenchmarkComparisonOut] = []
    for item in items:
        segment = item.industry or "Unspecified"
        cohort = next((c for c in cohorts if c.segment == segment), None)
        if not cohort:
            continue
        comparisons.append(
            BenchmarkComparisonOut(
                organization_id=item.organization_id,
                organization_name=item.organization_name,
                industry=item.industry,
                health_score=item.health_score,
                cohort_segment=segment,
                vs_cohort_health_pct=item.health_score - cohort.avg_health_score,
                vs_cohort_completion_pct=item.learning.completion_rate_pct
                - cohort.avg_completion_rate_pct,
                time_to_value_days=item.time_to_first_session_days,
                cohort_median_time_to_value_days=cohort.avg_time_to_value_days,
            )
        )

    comparisons.sort(key=lambda c: c.vs_cohort_health_pct)

    return BenchmarksResponse(cohorts=cohorts, comparisons=comparisons)
