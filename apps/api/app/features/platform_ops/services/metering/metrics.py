from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.features.platform_ops.schemas.metering import (
    CostAnomalyOut,
    DailySpendPointOut,
    OrgMeteringOut,
    WorkflowKey,
    WorkflowSpendOut,
)
from app.features.platform_ops.services.metering import pricing


def _month_start(today: Optional[date] = None) -> date:
    today = today or datetime.now(timezone.utc).date()
    return today.replace(day=1)


def _row_cost_cents(
    workflow: str, event_count: int, measured_tokens: int, fixed_cents: int
) -> Tuple[int, int]:
    wf: WorkflowKey = workflow if workflow in pricing.WORKFLOW_LABELS else "course_conversation"  # type: ignore
    tokens = pricing.estimate_tokens(wf, event_count, measured_tokens)
    variable = pricing.tokens_to_cost_cents(tokens, wf)
    return tokens, variable + max(0, fixed_cents)


def aggregate_usage_rows(
    rows: List[Dict[str, Any]],
    *,
    mtd_only: bool = False,
) -> Dict[str, Dict[str, Any]]:
    month_start = _month_start()
    org_map: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {
            "workflows": defaultdict(
                lambda: {
                    "event_count": 0,
                    "tokens": 0,
                    "cost_cents": 0,
                    "measured_tokens": 0,
                    "fixed_cost_cents": 0,
                }
            ),
            "daily": defaultdict(lambda: {"event_count": 0, "tokens": 0, "cost_cents": 0}),
            "workflow_daily": defaultdict(
                lambda: defaultdict(lambda: {"event_count": 0, "tokens": 0, "cost_cents": 0})
            ),
            "total_cost_cents": 0,
            "mtd_cost_cents": 0,
            "total_tokens": 0,
            "total_events": 0,
            "meta": {},
        }
    )

    for row in rows:
        org_id = str(row["organization_id"])
        workflow = row["workflow"]
        usage_date = row["usage_date"]
        if isinstance(usage_date, datetime):
            usage_date = usage_date.date()

        tokens, cost_cents = _row_cost_cents(
            workflow,
            row.get("event_count") or 0,
            row.get("measured_tokens") or 0,
            row.get("fixed_cost_cents") or 0,
        )
        events = row.get("event_count") or 0
        measured = row.get("measured_tokens") or 0
        fixed = row.get("fixed_cost_cents") or 0

        bucket = org_map[org_id]
        bucket["meta"] = {
            "organization_id": row["organization_id"],
            "organization_name": row["organization_name"],
            "industry": row.get("industry"),
            "plan_type": row.get("plan_type") or "free",
        }

        wf = bucket["workflows"][workflow]
        wf["event_count"] += events
        wf["tokens"] += tokens
        wf["cost_cents"] += cost_cents
        wf["measured_tokens"] += measured
        wf["fixed_cost_cents"] += fixed

        day = bucket["daily"][usage_date]
        day["event_count"] += events
        day["tokens"] += tokens
        day["cost_cents"] += cost_cents

        wf_day = bucket["workflow_daily"][workflow][usage_date]
        wf_day["event_count"] += events
        wf_day["tokens"] += tokens
        wf_day["cost_cents"] += cost_cents

        bucket["total_cost_cents"] += cost_cents
        bucket["total_tokens"] += tokens
        bucket["total_events"] += events
        if usage_date >= month_start:
            bucket["mtd_cost_cents"] += cost_cents

    if mtd_only:
        for org_id, bucket in org_map.items():
            bucket["total_cost_cents"] = bucket["mtd_cost_cents"]

    return org_map


def build_workflow_spend(
    workflows: Dict[str, Dict[str, int]], total_cents: int
) -> List[WorkflowSpendOut]:
    items: List[WorkflowSpendOut] = []
    for workflow, data in sorted(workflows.items(), key=lambda x: x[1]["cost_cents"], reverse=True):
        wf: WorkflowKey = workflow if workflow in pricing.WORKFLOW_LABELS else "course_conversation"  # type: ignore
        cost = data["cost_cents"]
        items.append(
            WorkflowSpendOut(
                workflow=wf,
                label=pricing.workflow_label(wf),
                event_count=data["event_count"],
                token_count=data["tokens"],
                cost_cents=cost,
                cost_usd=pricing.cents_to_usd(cost),
                pct_of_total=pricing.pct_of_total(cost, total_cents),
            )
        )
    return items


def build_daily_points(daily: Dict[date, Dict[str, int]]) -> List[DailySpendPointOut]:
    points: List[DailySpendPointOut] = []
    for day in sorted(daily.keys()):
        data = daily[day]
        points.append(
            DailySpendPointOut(
                date=day,
                cost_cents=data["cost_cents"],
                cost_usd=pricing.cents_to_usd(data["cost_cents"]),
                token_count=data["tokens"],
                event_count=data["event_count"],
            )
        )
    return points


def build_org_metering(
    org_id: str,
    bucket: Dict[str, Any],
    *,
    anomalies: Optional[List[CostAnomalyOut]] = None,
) -> OrgMeteringOut:
    meta = bucket.get("meta") or {}
    total_cents = bucket.get("total_cost_cents") or 0
    mtd_cents = bucket.get("mtd_cost_cents") or 0
    workflows = build_workflow_spend(bucket.get("workflows") or {}, total_cents)
    top = workflows[0] if workflows else None
    plan_type = meta.get("plan_type") or "free"
    quota = pricing.build_quota_status(plan_type, mtd_cents)

    return OrgMeteringOut(
        organization_id=meta.get("organization_id") or org_id,
        organization_name=meta.get("organization_name") or "Unknown",
        industry=meta.get("industry"),
        plan_type=plan_type,
        total_cost_cents=total_cents,
        total_cost_usd=pricing.cents_to_usd(total_cents),
        mtd_cost_cents=mtd_cents,
        mtd_cost_usd=pricing.cents_to_usd(mtd_cents),
        token_count=bucket.get("total_tokens") or 0,
        event_count=bucket.get("total_events") or 0,
        top_workflow=top.workflow if top else None,
        top_workflow_label=top.label if top else None,
        workflows=workflows,
        quota=quota,
        anomaly_count=len(anomalies or []),
    )


def detect_anomalies(org_map: Dict[str, Dict[str, Any]]) -> List[CostAnomalyOut]:
    anomalies: List[CostAnomalyOut] = []
    now = datetime.now(timezone.utc)

    for org_id, bucket in org_map.items():
        meta = bucket.get("meta") or {}
        daily: Dict[date, Dict[str, int]] = bucket.get("daily") or {}
        if len(daily) < 3:
            continue

        sorted_days = sorted(daily.keys(), reverse=True)
        recent_days = sorted_days[:7]
        prior_days = sorted_days[7:14]

        recent_cost = sum(daily[d]["cost_cents"] for d in recent_days)
        prior_cost = sum(daily[d]["cost_cents"] for d in prior_days) or 1
        spike_pct = round(((recent_cost - prior_cost) / prior_cost) * 100)

        org_name = meta.get("organization_name") or "Unknown"

        if recent_cost > 500 and spike_pct >= 75:
            anomalies.append(
                CostAnomalyOut(
                    organization_id=meta.get("organization_id"),
                    organization_name=org_name,
                    severity="critical" if spike_pct >= 150 else "high",
                    label="Spend spike",
                    message=f"{org_name} spend up {spike_pct}% vs prior week (${pricing.cents_to_usd(recent_cost)} vs ${pricing.cents_to_usd(prior_cost)})",
                    current_cost_cents=recent_cost,
                    baseline_cost_cents=prior_cost,
                    spike_pct=spike_pct,
                    detected_at=now,
                )
            )

        # Workflow-level spikes
        workflows = bucket.get("workflows") or {}
        total = bucket.get("total_cost_cents") or 1
        for workflow, data in workflows.items():
            wf: WorkflowKey = (
                workflow if workflow in pricing.WORKFLOW_LABELS else "course_conversation"
            )  # type: ignore
            share = pricing.pct_of_total(data["cost_cents"], total)
            if share >= 60 and data["cost_cents"] >= 300:
                anomalies.append(
                    CostAnomalyOut(
                        organization_id=meta.get("organization_id"),
                        organization_name=org_name,
                        workflow=wf,
                        workflow_label=pricing.workflow_label(wf),
                        severity="watch",
                        label="Concentrated spend",
                        message=f"{pricing.workflow_label(wf)} is {share}% of {org_name}'s API spend",
                        current_cost_cents=data["cost_cents"],
                        baseline_cost_cents=total - data["cost_cents"],
                        spike_pct=share,
                        detected_at=now,
                    )
                )

        quota = pricing.build_quota_status(
            meta.get("plan_type") or "free", bucket.get("mtd_cost_cents") or 0
        )
        if quota.status == "overage":
            anomalies.append(
                CostAnomalyOut(
                    organization_id=meta.get("organization_id"),
                    organization_name=org_name,
                    severity="critical",
                    label="Quota exceeded",
                    message=f"{org_name} exceeded monthly API budget by ${pricing.cents_to_usd(quota.overage_cents)}",
                    current_cost_cents=quota.used_cents,
                    baseline_cost_cents=quota.quota_cents,
                    spike_pct=quota.used_pct,
                    detected_at=now,
                )
            )
        elif quota.status == "warning":
            anomalies.append(
                CostAnomalyOut(
                    organization_id=meta.get("organization_id"),
                    organization_name=org_name,
                    severity="watch",
                    label="Approaching quota",
                    message=f"{org_name} has used {quota.used_pct}% of monthly API budget",
                    current_cost_cents=quota.used_cents,
                    baseline_cost_cents=quota.quota_cents,
                    spike_pct=quota.used_pct,
                    detected_at=now,
                )
            )

    anomalies.sort(key=lambda a: (a.severity != "critical", a.severity != "high", -a.spike_pct))
    return anomalies


def aggregate_platform_daily(org_map: Dict[str, Dict[str, Any]]) -> List[DailySpendPointOut]:
    daily_totals: Dict[date, Dict[str, int]] = defaultdict(
        lambda: {"event_count": 0, "tokens": 0, "cost_cents": 0}
    )
    for bucket in org_map.values():
        for day, data in (bucket.get("daily") or {}).items():
            daily_totals[day]["event_count"] += data["event_count"]
            daily_totals[day]["tokens"] += data["tokens"]
            daily_totals[day]["cost_cents"] += data["cost_cents"]
    return build_daily_points(daily_totals)


def aggregate_workflow_totals(org_map: Dict[str, Dict[str, Any]]) -> List[WorkflowSpendOut]:
    totals: Dict[str, Dict[str, int]] = defaultdict(
        lambda: {
            "event_count": 0,
            "tokens": 0,
            "cost_cents": 0,
            "measured_tokens": 0,
            "fixed_cost_cents": 0,
        }
    )
    for bucket in org_map.values():
        for workflow, data in (bucket.get("workflows") or {}).items():
            totals[workflow]["event_count"] += data["event_count"]
            totals[workflow]["tokens"] += data["tokens"]
            totals[workflow]["cost_cents"] += data["cost_cents"]
            totals[workflow]["measured_tokens"] += data.get("measured_tokens") or 0
            totals[workflow]["fixed_cost_cents"] += data.get("fixed_cost_cents") or 0
    total_cents = sum(v["cost_cents"] for v in totals.values())
    return build_workflow_spend(totals, total_cents)


def aggregate_workflow_daily(
    org_map: Dict[str, Dict[str, Any]],
    *,
    organization_id: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Returns (daily points with per-workflow USD + metadata, active workflow keys)."""
    daily: Dict[date, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    active_workflows: set[str] = set()

    buckets = (
        {organization_id: org_map[organization_id]}
        if organization_id and organization_id in org_map
        else org_map
    )

    for bucket in buckets.values():
        for workflow, days in (bucket.get("workflow_daily") or {}).items():
            for day, data in days.items():
                daily[day][workflow] += data["cost_cents"]
                daily[day]["_events"] += data["event_count"]
                daily[day]["_tokens"] += data["tokens"]
                if data["cost_cents"] > 0 or data["event_count"] > 0:
                    active_workflows.add(workflow)

    sorted_workflows = sorted(
        active_workflows,
        key=lambda w: sum(daily[d].get(w, 0) for d in daily),
        reverse=True,
    )

    points: List[Dict[str, Any]] = []
    for day in sorted(daily.keys()):
        cost_cents = sum(daily[day].get(w, 0) for w in sorted_workflows)
        wf_usd = {w: pricing.cents_to_usd(daily[day].get(w, 0)) for w in sorted_workflows}
        points.append(
            {
                "date": day,
                "cost_cents": cost_cents,
                "event_count": daily[day].get("_events", 0),
                "token_count": daily[day].get("_tokens", 0),
                "workflows": wf_usd,
            }
        )

    return points, sorted_workflows


def aggregate_platform_daily_by_workflow(
    org_map: Dict[str, Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], List[str]]:
    return aggregate_workflow_daily(org_map)


def top_orgs_by_workflow(
    org_map: Dict[str, Dict[str, Any]],
    *,
    limit: int = 3,
) -> Dict[str, List[Dict[str, Any]]]:
    """Top spending orgs per workflow."""
    by_workflow: Dict[str, List[Dict[str, Any]]] = defaultdict(list)

    for org_id, bucket in org_map.items():
        meta = bucket.get("meta") or {}
        for workflow, data in (bucket.get("workflows") or {}).items():
            if data["cost_cents"] <= 0:
                continue
            by_workflow[workflow].append(
                {
                    "organization_id": meta.get("organization_id") or org_id,
                    "organization_name": meta.get("organization_name") or "Unknown",
                    "cost_cents": data["cost_cents"],
                    "event_count": data["event_count"],
                    "token_count": data["tokens"],
                }
            )

    result: Dict[str, List[Dict[str, Any]]] = {}
    for workflow, orgs in by_workflow.items():
        orgs.sort(key=lambda o: o["cost_cents"], reverse=True)
        result[workflow] = orgs[:limit]
    return result
