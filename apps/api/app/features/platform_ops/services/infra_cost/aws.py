"""AWS Cost Explorer adapter — SalesNest services only (not the whole account)."""

from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.features.platform_ops.logging_bridge import get_logger
from app.features.platform_ops.settings_bridge import get_settings

logger = get_logger(__name__)

# ASG names look like: salesnest-dev-backend-20260730191053416300000004
_ASG_TS_SUFFIX = re.compile(r"-\d{10,}$")


def _month_bounds(today: Optional[date] = None) -> Tuple[str, str, str]:
    """Return (start, end_exclusive, today_iso) for Cost Explorer."""
    d = today or datetime.now(timezone.utc).date()
    start = d.replace(day=1).isoformat()
    if d.month == 12:
        end = date(d.year + 1, 1, 1).isoformat()
    else:
        end = date(d.year, d.month + 1, 1).isoformat()
    return start, end, d.isoformat()


def _friendly_service_label(asg_name: str, prefix: str) -> str:
    """
    Map ASG / resource name → product-facing SalesNest service label.

    salesnest-dev-backend-2026… → Backend (dev)
    salesnest-dev-course-video-worker-… → Course video worker (dev)
    """
    raw = (asg_name or "").strip()
    # CE GroupBy TAG keys often look like: aws:autoscaling:groupName$asg-name
    if "$" in raw:
        raw = raw.split("$", 1)[-1]
    raw = _ASG_TS_SUFFIX.sub("", raw)
    pref = prefix.lower().rstrip("-")
    lower = raw.lower()
    if lower.startswith(f"{pref}-"):
        rest = raw[len(pref) + 1 :]
    else:
        rest = raw
    parts = [p for p in rest.split("-") if p]
    env = parts[0] if parts else "unknown"
    service_parts = parts[1:] if len(parts) > 1 else parts
    service = " ".join(service_parts).strip() or raw
    service = service[:1].upper() + service[1:] if service else raw
    return f"{service} ({env})"


def _salesnest_asg_names(client: Any, *, start: str, end: str, prefix: str) -> List[str]:
    """Cost-allocation tag values for SalesNest Auto Scaling groups."""
    prefix_l = prefix.lower().rstrip("-")
    try:
        resp = client.get_tags(
            TimePeriod={"Start": start, "End": end},
            TagKey="aws:autoscaling:groupName",
        )
    except Exception as exc:
        logger.warning("aws_ce_get_tags_failed", error=str(exc))
        return []
    names: List[str] = []
    for value in resp.get("Tags") or []:
        if not value:
            continue
        if str(value).lower().startswith(f"{prefix_l}-"):
            names.append(str(value))
    return sorted(set(names))


def _asg_filter(asg_names: List[str]) -> Dict[str, Any]:
    return {
        "Tags": {
            "Key": "aws:autoscaling:groupName",
            "Values": asg_names,
            "MatchOptions": ["EQUALS"],
        }
    }


def fetch_aws_costs_mtd() -> Dict[str, Any]:
    """
    Live SalesNest AWS spend via Cost Explorer.

    Scoped to Auto Scaling groups whose names start with the configured prefix
    (default ``salesnest``) — not the entire shared AWS account bill.
    """
    settings = get_settings()
    access = (settings.aws_access_key_id or "").strip()
    secret = (settings.aws_secret_access_key or "").strip()
    region = settings.aws_region or "us-east-1"
    prefix = (settings.aws_cost_asg_prefix or "salesnest").strip() or "salesnest"

    if not access or not secret:
        return {
            "status": "unavailable",
            "mtd_usd": 0.0,
            "by_service": [],
            "daily": [],
            "message": "AWS credentials not configured (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY).",
        }

    try:
        import boto3
    except ImportError:
        return {
            "status": "unavailable",
            "mtd_usd": 0.0,
            "by_service": [],
            "daily": [],
            "message": "boto3 is not installed.",
        }

    start, end, today = _month_bounds()
    try:
        client = boto3.client(
            "ce",
            region_name="us-east-1",  # Cost Explorer is global, endpoint in us-east-1
            aws_access_key_id=access,
            aws_secret_access_key=secret,
        )
        asg_names = _salesnest_asg_names(client, start=start, end=end, prefix=prefix)
        if not asg_names:
            return {
                "status": "unavailable",
                "mtd_usd": 0.0,
                "by_service": [],
                "daily": [],
                "message": (
                    f"No SalesNest Auto Scaling groups found in Cost Explorer "
                    f"(prefix '{prefix}-'). Activate cost allocation tags or check naming."
                ),
            }

        cost_filter = _asg_filter(asg_names)
        by_service_resp = client.get_cost_and_usage(
            TimePeriod={"Start": start, "End": end},
            Granularity="MONTHLY",
            Metrics=["UnblendedCost"],
            Filter=cost_filter,
            GroupBy=[{"Type": "TAG", "Key": "aws:autoscaling:groupName"}],
        )
        daily_resp = client.get_cost_and_usage(
            TimePeriod={"Start": start, "End": end},
            Granularity="DAILY",
            Metrics=["UnblendedCost"],
            Filter=cost_filter,
        )
    except Exception as exc:
        logger.warning("aws_cost_explorer_failed", error=str(exc))
        return {
            "status": "unavailable",
            "mtd_usd": 0.0,
            "by_service": [],
            "daily": [],
            "message": f"Cost Explorer error: {exc}",
        }

    # Merge duplicate ASG generations for the same logical service.
    merged: Dict[str, float] = {}
    mtd = 0.0
    for result in by_service_resp.get("ResultsByTime", []):
        for group in result.get("Groups", []):
            keys = group.get("Keys") or ["Unknown"]
            amount = float(group.get("Metrics", {}).get("UnblendedCost", {}).get("Amount", 0) or 0)
            if amount <= 0:
                continue
            mtd += amount
            label = _friendly_service_label(keys[0], prefix)
            merged[label] = merged.get(label, 0.0) + amount

    by_service: List[Dict[str, Any]] = [
        {"service": label, "amount_usd": round(amount, 4), "hint": "SalesNest ASG compute"}
        for label, amount in sorted(merged.items(), key=lambda row: row[1], reverse=True)
    ]

    daily: List[Dict[str, Any]] = []
    for result in daily_resp.get("ResultsByTime", []):
        period = result.get("TimePeriod") or {}
        day = period.get("Start") or today
        if day > today:
            continue
        amount = float(result.get("Total", {}).get("UnblendedCost", {}).get("Amount", 0) or 0)
        daily.append({"date": day, "amount_usd": round(amount, 4)})

    service_list = ", ".join(s["service"] for s in by_service[:5]) or "none"
    return {
        "status": "live",
        "mtd_usd": round(mtd, 4),
        "by_service": by_service,
        "daily": daily,
        "region": region,
        "asg_count": len(asg_names),
        "message": (
            f"Live SalesNest AWS only ({len(asg_names)} ASGs · {service_list}). "
            "Shared account spend excluded."
        ),
    }


def estimate_aws_from_signals(*, llm_mtd_usd: float) -> Dict[str, Any]:
    """Heuristic when Cost Explorer is unavailable — SalesNest service overlay."""
    backend = max(12.0, llm_mtd_usd * 0.20)
    voice = max(8.0, llm_mtd_usd * 0.12)
    frontend = 6.0
    kokoro = 8.0
    course_video = 4.0
    items = [
        {"service": "Backend (est.)", "amount_usd": round(backend, 2)},
        {"service": "Voice agent (est.)", "amount_usd": round(voice, 2)},
        {"service": "Kokoro TTS (est.)", "amount_usd": round(kokoro, 2)},
        {"service": "Frontend (est.)", "amount_usd": round(frontend, 2)},
        {"service": "Course video worker (est.)", "amount_usd": round(course_video, 2)},
    ]
    mtd = sum(i["amount_usd"] for i in items)
    today = datetime.now(timezone.utc).date()
    start = today.replace(day=1)
    days = (today - start).days + 1
    daily = []
    per_day = mtd / max(days, 1)
    for i in range(days):
        d = start + timedelta(days=i)
        daily.append({"date": d.isoformat(), "amount_usd": round(per_day, 4)})
    return {
        "status": "estimated",
        "mtd_usd": round(mtd, 2),
        "by_service": items,
        "daily": daily,
        "message": "Estimated SalesNest AWS services (Cost Explorer credentials not configured).",
    }
