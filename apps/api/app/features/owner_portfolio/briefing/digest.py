"""Generate Weekly Digest entries from live portfolio signals."""

from __future__ import annotations

import hashlib
from datetime import timedelta
from typing import Any, Optional

from app.features.owner_portfolio.schemas import (
    FingerprintOut,
    ManagerLagOut,
    PortfolioRiskOut,
    StoreRowOut,
)
from app.models.organizations import Organization

from .algorithms import parse_iso, topic_for_risk_type, utcnow
from .state import entry_state, snooze_active
from .types import TOPIC_SEVERITY, TopicCategory


def _stable_id(*parts: str) -> str:
    raw = "|".join(parts)
    return "be_" + hashlib.sha256(raw.encode()).hexdigest()[:16]


def _spark(seed: str, base: float, n: int = 8) -> list[float]:
    h = int(hashlib.sha256(seed.encode()).hexdigest()[:8], 16)
    vals = [base]
    cur = base
    for i in range(1, n):
        delta = ((h >> (i * 3)) % 7) - 3
        cur = max(0.0, min(100.0, cur + delta * 1.4))
        vals.append(round(cur, 1))
    return vals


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
) -> list[dict[str, Any]]:
    """
    Rule-driven digest generation. Each entry names the store first and includes
    a plain-language trigger explanation + supporting metric.
    """
    now = utcnow()
    unit_by_name = {u.name: u for u in units}
    entries: list[dict[str, Any]] = []

    # 1) Open portfolio risks → digest entries
    for risk in risks:
        if risk.status != "open":
            continue
        topic = topic_for_risk_type(risk.risk_type)
        severity = TOPIC_SEVERITY.get(topic, 2)
        if risk.impact_usd >= 25000:
            severity = max(severity, 4)
        eid = _stable_id("risk", risk.id)
        detected = risk.detected_at or (now - timedelta(days=2))
        primary = risk.primary_action or "Message Manager"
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
                    "type": "number",
                    "label": "At risk",
                    "value": round(risk.impact_usd),
                    "format": "usd",
                    "sparkline": None,
                },
                "trigger_explanation": (
                    f"Flagged because estimated impact crossed the portfolio risk threshold "
                    f"(${risk.impact_usd:,.0f} at stake)."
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
                    "impact_usd": risk.impact_usd,
                },
                "alert_type": risk.risk_type,
            }
        )

    # 2) Manager lag / disengagement
    for lag in manager_lag:
        if lag.pending_reviews < 3 and (lag.oldest_pending_hours or 0) < 72:
            continue
        unit = unit_by_name.get(lag.dealership_name)
        if not unit:
            continue
        days = max(1, int((lag.oldest_pending_hours or 24) / 24))
        eid = _stable_id("mgr_lag", str(unit.id))
        topic = TopicCategory.PEOPLE.value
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
                "timestamp": (
                    now - timedelta(hours=min(lag.oldest_pending_hours or 48, 240))
                ).isoformat(),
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

    # 3) Training / readiness from store rows
    for store in stores:
        if store.module_completion_pct >= 70 and store.high_risk_dropoffs < 2:
            continue
        name = store.dealership_name
        if store.high_risk_dropoffs >= 2:
            topic = TopicCategory.TURNOVER.value
            eid = _stable_id("dropoff", str(store.dealership_id))
            spark = _spark(eid, 100 - store.module_completion_pct)
            entries.append(
                {
                    "id": eid,
                    "store_id": str(store.dealership_id),
                    "store_name": name,
                    "topic_category": topic,
                    "severity": TOPIC_SEVERITY[topic],
                    "headline": (
                        f"{name} — {store.high_risk_dropoffs} reps showing turnover-risk signals"
                    ),
                    "detail_line": (
                        f"Completion at {store.module_completion_pct:.0f}% with "
                        f"{store.high_risk_dropoffs} high-risk drop-offs this cycle."
                    ),
                    "supporting_metric": {
                        "type": "sparkline",
                        "label": "Risk trajectory",
                        "value": store.high_risk_dropoffs,
                        "format": "int",
                        "sparkline": spark,
                    },
                    "trigger_explanation": (
                        "Flagged because 2+ reps crossed the high-risk drop-off threshold "
                        "in the current onboarding window."
                    ),
                    "timestamp": (now - timedelta(days=1, hours=4)).isoformat(),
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
        elif store.module_completion_pct < 70:
            topic = TopicCategory.TRAINING.value
            eid = _stable_id("ramp", str(store.dealership_id))
            spark = _spark(eid, store.module_completion_pct)
            days = store.avg_onboarding_days
            entries.append(
                {
                    "id": eid,
                    "store_id": str(store.dealership_id),
                    "store_name": name,
                    "topic_category": topic,
                    "severity": TOPIC_SEVERITY[topic],
                    "headline": (
                        f"{name} — readiness slipped; ramp at "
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
                    "timestamp": (now - timedelta(days=2, hours=6)).isoformat(),
                    "suggested_actions": [
                        {"label": "Push Module", "action_type": "primary"},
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

    # 4) DNA staleness / product gaps from fingerprints
    for gap in fingerprints.product_gaps or []:
        if gap.signal_type not in {"critical", "watch"}:
            continue
        unit = unit_by_name.get(gap.store)
        if not unit:
            continue
        topic = TopicCategory.TRAINING.value
        eid = _stable_id("dna_gap", str(unit.id), gap.brand)
        entries.append(
            {
                "id": eid,
                "store_id": str(unit.id),
                "store_name": gap.store,
                "topic_category": topic,
                "severity": 3 if gap.signal_type == "critical" else 2,
                "headline": (f"{gap.store} — {gap.brand} training lagging inventory mix"),
                "detail_line": gap.pinpointer,
                "supporting_metric": {
                    "type": "percentage",
                    "label": "Training coverage",
                    "value": round(gap.training_completion_pct, 1),
                    "format": "pct",
                    "sparkline": None,
                },
                "trigger_explanation": (
                    "Flagged because inventory mix shifted faster than training completion "
                    f"(gap score {gap.gap_score:.0f})."
                ),
                "timestamp": (now - timedelta(days=3)).isoformat(),
                "suggested_actions": [
                    {"label": "Approve Update", "action_type": "primary"},
                    {"label": "Snooze 7 days", "action_type": "snooze"},
                    {"label": "Mark Reviewed", "action_type": "mark_reviewed"},
                    {"label": "Dismiss", "action_type": "dismiss"},
                ],
                "source_object_ref": {
                    "kind": "product_gap",
                    "brand": gap.brand,
                    "gap_score": gap.gap_score,
                    "inventory_change_pct": gap.inventory_change_pct,
                    "training_completion_pct": gap.training_completion_pct,
                },
                "alert_type": "DNA Staleness",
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
