from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.features.platform_ops.schemas.engagement import (
    ActivityMetricsOut,
    AtRiskSignalOut,
    FeatureAdoptionOut,
    LearningEngagementOut,
    OrgEngagementOut,
    RiskLevel,
    TrendDirection,
)


def _pct(numerator: int, denominator: int) -> int:
    if denominator <= 0:
        return 0
    return round((numerator / denominator) * 100)


def _trend(current: int, previous: int) -> Tuple[TrendDirection, int]:
    if previous == 0 and current == 0:
        return "flat", 0
    if previous == 0:
        return "up", 100
    delta = round(((current - previous) / previous) * 100)
    if delta > 5:
        return "up", delta
    if delta < -5:
        return "down", abs(delta)
    return "flat", abs(delta)


def build_activity(row: Dict[str, Any]) -> ActivityMetricsOut:
    team_size = row.get("team_count") or row.get("team_size") or 0
    wau = row.get("wau") or 0
    trend, trend_pct = _trend(wau, row.get("prev_wau") or 0)

    return ActivityMetricsOut(
        dau=row.get("dau") or 0,
        wau=wau,
        mau=row.get("mau") or 0,
        admin_wau=row.get("admin_wau") or 0,
        rep_wau=row.get("rep_wau") or 0,
        team_size=team_size,
        active_rate_pct=_pct(wau, team_size),
        trend=trend,
        trend_pct=trend_pct,
    )


def build_adoption(row: Dict[str, Any]) -> FeatureAdoptionOut:
    library_count = row.get("library_usage_count") or 0
    analytics_sessions = row.get("analytics_sessions") or 0
    integration_count = row.get("integration_count") or 0
    coaching_sessions = row.get("coaching_sessions") or 0
    workspace_watch = bool(row.get("workspace_watch_enabled"))

    library = library_count > 0
    analytics = workspace_watch or analytics_sessions > 0
    integrations = integration_count > 0
    coaching = coaching_sessions > 0

    adopted = sum([library, analytics, integrations, coaching])

    return FeatureAdoptionOut(
        library=library,
        analytics=analytics,
        integrations=integrations,
        coaching=coaching,
        adoption_score=_pct(adopted, 4),
        library_usage_count=library_count,
        analytics_sessions=analytics_sessions,
        integration_count=integration_count,
        coaching_sessions=coaching_sessions,
    )


def build_learning(row: Dict[str, Any]) -> LearningEngagementOut:
    total_enrollments = row.get("total_enrollments") or 0
    completed_enrollments = row.get("completed_enrollments") or 0
    modules_started = row.get("modules_started") or 0
    modules_completed = row.get("modules_completed") or 0
    modules_passed = row.get("modules_passed") or 0
    modules_attempted = row.get("modules_attempted") or 0
    time_spent = row.get("total_time_spent_seconds") or 0

    return LearningEngagementOut(
        total_enrollments=total_enrollments,
        completed_enrollments=completed_enrollments,
        completion_rate_pct=(
            _pct(completed_enrollments, total_enrollments)
            if total_enrollments
            else _pct(modules_completed, modules_started)
        ),
        modules_started=modules_started,
        modules_completed=modules_completed,
        pass_rate_pct=_pct(modules_passed, modules_attempted),
        avg_time_spent_minutes=round(time_spent / max(modules_started, 1) / 60),
        training_sessions=row.get("training_sessions") or 0,
        training_completed=row.get("training_completed") or 0,
        drop_off_module=row.get("drop_off_module"),
    )


def _days_between(start: Optional[datetime], end: Optional[datetime]) -> Optional[int]:
    if not start or not end:
        return None
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    if end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    return max(0, (end - start).days)


def build_at_risk_signals(
    row: Dict[str, Any], activity: ActivityMetricsOut, learning: LearningEngagementOut
) -> List[AtRiskSignalOut]:
    signals: List[AtRiskSignalOut] = []
    team_size = activity.team_size
    hatch_enabled = bool(row.get("hatch_enabled"))
    onboarding_done = bool(row.get("onboarding_completed"))
    org_created = row.get("org_created_at")
    onboarding_completed_at = row.get("onboarding_completed_at")

    days_since_onboarding = _days_between(
        onboarding_completed_at or row.get("onboarding_started_at") or org_created,
        datetime.now(timezone.utc),
    )

    if team_size > 0 and activity.wau == 0:
        if days_since_onboarding is None or days_since_onboarding >= 14:
            signals.append(
                AtRiskSignalOut(
                    rule="no_login",
                    label="No recent logins",
                    severity="critical",
                    message="No users active in the last 7 days",
                )
            )

    if activity.trend == "down" and activity.trend_pct >= 25:
        signals.append(
            AtRiskSignalOut(
                rule="engagement_decline",
                label="Engagement declining",
                severity="at_risk",
                message=f"Weekly active users down {activity.trend_pct}% vs prior week",
            )
        )

    if learning.completion_rate_pct < 20 and learning.modules_started >= 5:
        signals.append(
            AtRiskSignalOut(
                rule="low_completion",
                label="Low completion rate",
                severity="at_risk",
                message=f"Only {learning.completion_rate_pct}% learning completion",
            )
        )

    if hatch_enabled and onboarding_done and learning.total_enrollments == 0:
        if days_since_onboarding is None or days_since_onboarding >= 7:
            signals.append(
                AtRiskSignalOut(
                    rule="no_enrollments",
                    label="No enrollments post-onboarding",
                    severity="watch",
                    message="Hatch enabled but no course enrollments yet",
                )
            )

    if team_size > 1 and activity.admin_wau == 0 and activity.rep_wau > 0:
        signals.append(
            AtRiskSignalOut(
                rule="admin_inactive",
                label="Admin inactive",
                severity="watch",
                message="Reps are active but admin has not logged in this week",
            )
        )

    return signals


def risk_level_from_signals(signals: List[AtRiskSignalOut], health_score: int) -> RiskLevel:
    if any(s.severity == "critical" for s in signals) or health_score < 40:
        return "critical"
    if any(s.severity == "at_risk" for s in signals) or health_score < 60:
        return "at_risk"
    if signals or health_score < 75:
        return "watch"
    return "healthy"


def compute_health_score(
    activity: ActivityMetricsOut,
    adoption: FeatureAdoptionOut,
    learning: LearningEngagementOut,
) -> int:
    activity_score = min(100, activity.active_rate_pct * 1.2)
    learning_score = (learning.completion_rate_pct * 0.6) + (learning.pass_rate_pct * 0.4)
    adoption_score = adoption.adoption_score
    trend_bonus = 10 if activity.trend == "up" else (-10 if activity.trend == "down" else 0)

    composite = (
        activity_score * 0.4
        + learning_score * 0.3
        + adoption_score * 0.2
        + max(0, 50 + trend_bonus) * 0.1
    )
    return max(0, min(100, round(composite)))


def build_org_engagement(row: Dict[str, Any]) -> OrgEngagementOut:
    activity = build_activity(row)
    adoption = build_adoption(row)
    learning = build_learning(row)
    health_score = compute_health_score(activity, adoption, learning)
    signals = build_at_risk_signals(row, activity, learning)
    risk_level = risk_level_from_signals(signals, health_score)

    onboarding_anchor = row.get("onboarding_completed_at") or row.get("onboarding_started_at")
    first_session = row.get("first_session_at")
    org_created = row.get("org_created_at")

    return OrgEngagementOut(
        organization_id=row["organization_id"],
        organization_name=row["organization_name"],
        industry=row.get("industry"),
        health_score=health_score,
        risk_level=risk_level,
        activity=activity,
        adoption=adoption,
        learning=learning,
        at_risk_signals=signals,
        days_since_onboarding=_days_between(
            onboarding_anchor or org_created, datetime.now(timezone.utc)
        ),
        time_to_first_session_days=_days_between(org_created, first_session),
    )
