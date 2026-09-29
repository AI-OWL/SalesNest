"""Generate Weekly Digest entries from live portfolio signals."""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from app.features.owner_portfolio.overview import _first_stalled_at, _signal_spark
from app.features.owner_portfolio.schemas import (
    FingerprintOut,
    ManagerLagOut,
    PortfolioRiskOut,
    StoreRowOut,
)
from app.models.company_dna import CompanyDna
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.organizations import Organization

from .algorithms import parse_iso, topic_for_risk_type, utcnow
from .state import entry_state, snooze_active
from .types import TOPIC_SEVERITY, TopicCategory


def _stable_id(*parts: str) -> str:
    raw = "|".join(parts)
    return "be_" + hashlib.sha256(raw.encode()).hexdigest()[:16]


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if getattr(dt, "tzinfo", None) is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _apply_entry_state(raw: dict[str, Any], state: dict[str, Any]) -> dict[str, Any]:
    st = entry_state(state, raw["id"])
    now = utcnow()
    snooze_until = parse_iso(st.get("snooze_until"))
    read_status = st.get("read_status") or "unread"
    if st.get("owner_action") in {"dismissed", "marked_reviewed", "messaged_manager"}:
        read_status = "read"
    out = {
        **raw,
        "read_status": read_status,
        "snooze_until": snooze_until.isoformat() if snooze_until else None,
        "owner_action": st.get("owner_action"),
    }
    if snooze_active(st, now=now):
        out["is_snoozed"] = True
    else:
        out["is_snoozed"] = False
    return out


def build_digest_entries(
    *,
    stores: list[StoreRowOut],
    units: list[Organization],
    manager_lag: list[ManagerLagOut],
    fingerprints: FingerprintOut,
    risks: list[PortfolioRiskOut],
    state: dict[str, Any],
    lms_by_org: dict[UUID, tuple[list[HatchEnrollment], list[HatchModuleProgress]]] | None = None,
    dna_map: dict[UUID, CompanyDna] | None = None,
) -> list[dict[str, Any]]:
    """
    Rule-driven digest generation. Each entry names the store first and includes
    a plain-language trigger explanation + supporting metric.
    """
    now = utcnow()
    unit_by_name = {u.name: u for u in units}
    store_by_id = {s.dealership_id: s for s in stores}
    lms = lms_by_org or {}
    dna_map = dna_map or {}
    entries: list[dict[str, Any]] = []
    covered: set[tuple[str, str]] = set()

    def _store_spark(store: StoreRowOut | None) -> list[float] | None:
        if store is None:
            return None
        enrolls, progress = lms.get(store.dealership_id, ([], []))
        spark = _signal_spark(store, enrolls, progress)
        return spark or None

    # 1) Open portfolio risks → digest entries
    for risk in risks:
        if risk.status != "open":
            continue
        topic = topic_for_risk_type(risk.risk_type)
        severity = TOPIC_SEVERITY.get(topic, 2)
        if risk.priority_score >= 75:
            severity = max(severity, 4)
        eid = _stable_id("risk", risk.id)
        detected = risk.detected_at or now
        primary = risk.primary_action or "Message Manager"
        store = store_by_id.get(risk.dealership_id)
        spark = list(risk.signal_30d) if getattr(risk, "signal_30d", None) else _store_spark(store)
        covered.add((str(risk.dealership_id), topic))
        entries.append(
            {
                "id": eid,
                "store_id": str(risk.dealership_id),
                "store_name": risk.store_name,
                "topic_category": topic,
                "severity": severity,
                "headline": f"{risk.store_name} — {risk.risk_type.lower()}",
                "detail_line": risk.root_cause,
                "supporting_metric": {
                    "type": "sparkline" if spark else "number",
                    "label": "Priority",
                    "value": risk.priority_score,
                    "format": "int",
                    "sparkline": spark,
                },
                "trigger_explanation": (
                    f"Flagged because the operational priority score reached "
                    f"{risk.priority_score}/100."
                ),
                "timestamp": (
                    detected.isoformat() if hasattr(detected, "isoformat") else str(detected)
                ),
                "suggested_actions": [
                    {"label": primary, "action_type": "primary"},
                    {"label": "Snooze 7 days", "action_type": "snooze"},
                    {"label": "Mark Reviewed", "action_type": "mark_reviewed"},
                    {"label": "Dismiss", "action_type": "dismiss"},
                ],
                "source_object_ref": {
                    "kind": "portfolio_risk",
                    "id": risk.id,
                    "risk_type": risk.risk_type,
                    "timeline_note": risk.timeline_note,
                    "priority_score": risk.priority_score,
                },
                "alert_type": risk.risk_type,
            }
        )

    # 2) Manager lag — only when not already in risks
    for lag in manager_lag:
        if lag.pending_reviews < 3 and (lag.oldest_pending_hours or 0) < 72:
            continue
        unit = unit_by_name.get(lag.dealership_name)
        if not unit:
            continue
        if (str(unit.id), TopicCategory.PEOPLE.value) in covered:
            continue
        days = max(1, int((lag.oldest_pending_hours or 24) / 24))
        eid = _stable_id("mgr_lag", str(unit.id))
        topic = TopicCategory.PEOPLE.value
        covered.add((str(unit.id), topic))
        oldest_hours = lag.oldest_pending_hours or 0
        raised = now - timedelta(hours=oldest_hours) if oldest_hours else now
        entries.append(
            {
                "id": eid,
                "store_id": str(unit.id),
                "store_name": lag.dealership_name,
                "topic_category": topic,
                "severity": TOPIC_SEVERITY[topic],
                "headline": (
                    f"{lag.dealership_name} — manager hasn't cleared coaching flags "
                    f"in {days} day{'s' if days != 1 else ''}"
                ),
                "detail_line": (
                    f"{lag.pending_reviews} coaching item"
                    f"{'s' if lag.pending_reviews != 1 else ''} pending"
                    f"{f' · oldest {int(lag.oldest_pending_hours)}h' if lag.oldest_pending_hours else ''}."
                ),
                "supporting_metric": {
                    "type": "number",
                    "label": "Pending reviews",
                    "value": lag.pending_reviews,
                    "format": "int",
                    "sparkline": None,
                },
                "trigger_explanation": (
                    "Flagged because pending manager coaching reviews exceeded 3 items "
                    "or sat unresolved for 72+ hours."
                ),
                "timestamp": raised.isoformat(),
                "suggested_actions": [
                    {"label": "Message Manager", "action_type": "primary"},
                    {"label": "Snooze 7 days", "action_type": "snooze"},
                    {"label": "Mark Reviewed", "action_type": "mark_reviewed"},
                    {"label": "Dismiss", "action_type": "dismiss"},
                ],
                "source_object_ref": {
                    "kind": "manager_lag",
                    "pending_reviews": lag.pending_reviews,
                    "oldest_pending_hours": lag.oldest_pending_hours,
                    "lag_label": lag.lag_label,
                },
                "alert_type": "Manager Disengagement",
            }
        )

    # 3) Training / drop-offs not already covered by a portfolio risk
    for store in stores:
        enrolls, progress = lms.get(store.dealership_id, ([], []))
        spark = _store_spark(store)
        if store.high_risk_dropoffs >= 2:
            topic = TopicCategory.TURNOVER.value
            if (str(store.dealership_id), topic) not in covered:
                covered.add((str(store.dealership_id), topic))
                stalled_at = _first_stalled_at(enrolls, now) or now
                eid = _stable_id("dropoff", str(store.dealership_id))
                entries.append(
                    {
                        "id": eid,
                        "store_id": str(store.dealership_id),
                        "store_name": store.dealership_name,
                        "topic_category": topic,
                        "severity": TOPIC_SEVERITY[topic],
                        "headline": (
                            f"{store.dealership_name} — {store.high_risk_dropoffs} reps "
                            "showing turnover-risk signals"
                        ),
                        "detail_line": (
                            f"Completion at {store.module_completion_pct:.0f}% with "
                            f"{store.high_risk_dropoffs} high-risk drop-offs this cycle."
                        ),
                        "supporting_metric": {
                            "type": "sparkline" if spark else "number",
                            "label": "Flagged reps",
                            "value": store.high_risk_dropoffs,
                            "format": "int",
                            "sparkline": spark,
                        },
                        "trigger_explanation": (
                            "Flagged because 2+ reps crossed the high-risk drop-off threshold "
                            "in the current onboarding window."
                        ),
                        "timestamp": stalled_at.isoformat(),
                        "suggested_actions": [
                            {"label": "Message Manager", "action_type": "primary"},
                            {"label": "Snooze 7 days", "action_type": "snooze"},
                            {"label": "Mark Reviewed", "action_type": "mark_reviewed"},
                            {"label": "Dismiss", "action_type": "dismiss"},
                        ],
                        "source_object_ref": {
                            "kind": "store_dropoffs",
                            "high_risk_dropoffs": store.high_risk_dropoffs,
                            "module_completion_pct": store.module_completion_pct,
                        },
                        "alert_type": "Turnover Risk",
                    }
                )
        elif store.module_completion_pct < 70 and store.active_new_hires > 0:
            topic = TopicCategory.TRAINING.value
            if (str(store.dealership_id), topic) not in covered:
                covered.add((str(store.dealership_id), topic))
                eid = _stable_id("ramp", str(store.dealership_id))
                days = store.avg_onboarding_days
                starts = [_aware(e.enrolled_at) for e in enrolls if _aware(e.enrolled_at)]
                raised = min(starts) if starts else now
                entries.append(
                    {
                        "id": eid,
                        "store_id": str(store.dealership_id),
                        "store_name": store.dealership_name,
                        "topic_category": topic,
                        "severity": TOPIC_SEVERITY[topic],
                        "headline": (
                            f"{store.dealership_name} — readiness slipped; ramp at "
                            f"{store.module_completion_pct:.0f}% completion"
                        ),
                        "detail_line": (
                            f"{store.active_new_hires} active new hire"
                            f"{'s' if store.active_new_hires != 1 else ''}"
                            + (
                                f" averaging {days:.0f} days in onboarding."
                                if days is not None
                                else " still in onboarding."
                            )
                        ),
                        "supporting_metric": {
                            "type": "percentage",
                            "label": "Module completion",
                            "value": round(store.module_completion_pct, 1),
                            "format": "pct",
                            "sparkline": spark,
                        },
                        "trigger_explanation": (
                            "Flagged because store module completion fell below the 70% "
                            "portfolio readiness floor."
                        ),
                        "timestamp": raised.isoformat(),
                        "suggested_actions": [
                            {"label": "Message Manager", "action_type": "primary"},
                            {"label": "Snooze 7 days", "action_type": "snooze"},
                            {"label": "Mark Reviewed", "action_type": "mark_reviewed"},
                            {"label": "Dismiss", "action_type": "dismiss"},
                        ],
                        "source_object_ref": {
                            "kind": "store_readiness",
                            "module_completion_pct": store.module_completion_pct,
                            "active_new_hires": store.active_new_hires,
                            "avg_onboarding_days": store.avg_onboarding_days,
                        },
                        "alert_type": "Ramp Delay",
                    }
                )

    # 4) Company Information — only when a live profile is weak or stale (never “missing DNA” filler)
    for unit in units:
        dna = dna_map.get(unit.id)
        if not dna:
            continue
        overall = None
        if isinstance(dna.health_scores, dict) and dna.health_scores.get("overall") is not None:
            try:
                overall = float(dna.health_scores.get("overall"))
            except (TypeError, ValueError):
                overall = None
        updated = _aware(getattr(dna, "updated_at", None) or getattr(dna, "dna_built_at", None))
        days_ago = max(0, (now - updated).days) if updated else None
        stale = days_ago is not None and days_ago > 30
        weak = overall is not None and overall < 40
        if not (stale or weak):
            continue
        topic = TopicCategory.TRAINING.value
        eid = _stable_id("dna", str(unit.id))
        entries.append(
            {
                "id": eid,
                "store_id": str(unit.id),
                "store_name": unit.name,
                "topic_category": topic,
                "severity": 3 if weak else 2,
                "headline": (
                    f"{unit.name} — Company Information "
                    + (
                        f"health at {overall:.0f}%"
                        if overall is not None
                        else f"last updated {days_ago}d ago"
                    )
                ),
                "detail_line": (
                    (f"Overall DNA health {overall:.0f}%." if overall is not None else "")
                    + (
                        f" Last edited {days_ago} day{'s' if days_ago != 1 else ''} ago."
                        if days_ago is not None
                        else ""
                    )
                ).strip(),
                "supporting_metric": {
                    "type": "percentage",
                    "label": "DNA health",
                    "value": round(overall or 0, 1),
                    "format": "pct",
                    "sparkline": None,
                },
                "trigger_explanation": (
                    "Flagged because DNA health is below 40% or the profile has not been "
                    "updated in more than 30 days."
                ),
                "timestamp": (updated or now).isoformat(),
                "suggested_actions": [
                    {"label": "Approve Update", "action_type": "primary"},
                    {"label": "Snooze 7 days", "action_type": "snooze"},
                    {"label": "Mark Reviewed", "action_type": "mark_reviewed"},
                    {"label": "Dismiss", "action_type": "dismiss"},
                ],
                "source_object_ref": {
                    "kind": "company_dna",
                    "overall": overall,
                    "days_ago": days_ago,
                },
                "alert_type": "DNA Staleness",
            }
        )

    # 5) Rep LMS high-risk signals
    for sig in fingerprints.rep_readiness or []:
        if getattr(sig, "signal_type", None) != "high_risk":
            continue
        unit = unit_by_name.get(sig.store)
        if not unit:
            continue
        eid = _stable_id("rep", str(unit.id), sig.rep_name or "")
        entries.append(
            {
                "id": eid,
                "store_id": str(unit.id),
                "store_name": sig.store,
                "topic_category": TopicCategory.PEOPLE.value,
                "severity": 4,
                "headline": f"{sig.store} — {sig.rep_name} high-risk training signal",
                "detail_line": sig.pinpointer,
                "supporting_metric": {
                    "type": "percentage",
                    "label": "Quiz score",
                    "value": round(float(sig.quiz_score or 0), 1),
                    "format": "pct",
                    "sparkline": None,
                },
                "trigger_explanation": (
                    "Flagged from live module progress: "
                    + ", ".join(sig.flags[:3] or ["multiple risk flags"])
                    + "."
                ),
                "timestamp": now.isoformat(),
                "suggested_actions": [
                    {"label": "Message Manager", "action_type": "primary"},
                    {"label": "Snooze 7 days", "action_type": "snooze"},
                    {"label": "Mark Reviewed", "action_type": "mark_reviewed"},
                    {"label": "Dismiss", "action_type": "dismiss"},
                ],
                "source_object_ref": {
                    "kind": "rep_readiness",
                    "rep_name": sig.rep_name,
                    "flags": list(sig.flags or []),
                    "time_spent_minutes": sig.time_spent_minutes,
                    "quiz_attempts": sig.quiz_attempts,
                },
                "alert_type": "Rep Readiness",
            }
        )

    # Deduplicate by id (risk may overlap manager lag)
    seen: set[str] = set()
    unique: list[dict[str, Any]] = []
    for e in entries:
        if e["id"] in seen:
            continue
        seen.add(e["id"])
        unique.append(_apply_entry_state(e, state))

    return unique


def positive_highlight(stores: list[StoreRowOut]) -> Optional[dict[str, Any]]:
    """Optional calm-week callout when the feed is empty."""
    best = None
    for s in stores:
        if s.module_completion_pct < 90:
            continue
        if best is None or s.module_completion_pct > best.module_completion_pct:
            best = s
    if not best:
        return None
    return {
        "store_name": best.dealership_name,
        "text": (
            f"{best.dealership_name} hit a {best.module_completion_pct:.0f}% readiness high "
            "this cycle."
        ),
    }
