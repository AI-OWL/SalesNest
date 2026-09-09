"""Generate Action Items & Approvals queue from portfolio signals."""

from __future__ import annotations

import hashlib
from datetime import timedelta
from typing import Any

from app.ai_harness import (
    apply_confidence_to_item,
    resolve_bulk_policy,
    score_suggestion_confidence,
)
from app.features.owner_portfolio.schemas import FingerprintOut, StoreRowOut
from app.models.organizations import Organization

from .algorithms import parse_iso, sort_action_queue, utcnow
from .state import action_state
from .types import ActionStatus, RequestType


def _stable_id(*parts: str) -> str:
    raw = "|".join(parts)
    return "ai_" + hashlib.sha256(raw.encode()).hexdigest()[:16]


def _apply_action_state(raw: dict[str, Any], state: dict[str, Any]) -> dict[str, Any]:
    st = action_state(state, raw["id"])
    status = st.get("status") or ActionStatus.PENDING.value
    # Auto-expire pending items past expires_at
    expires = parse_iso(raw.get("expires_at"))
    now = utcnow()
    if status == ActionStatus.PENDING.value and expires and expires <= now:
        status = ActionStatus.AUTO_EXPIRED.value
    return {
        **raw,
        "status": status,
        "decided_by": st.get("decided_by"),
        "decided_at": st.get("decided_at"),
        "outcome_after_decision": st.get("outcome_after_decision"),
    }


def _with_harness_fields(item: dict[str, Any], *, signal_strength: float) -> dict[str, Any] | None:
    """Attach confidence + enforce bulk policy at generation time."""
    policy = resolve_bulk_policy(
        request_type=str(item.get("request_type") or ""),
        claimed_bulk_approvable=bool(item.get("is_bulk_approvable")),
        item=item,
    )
    item = {**item, "is_bulk_approvable": policy.is_bulk_approvable}
    if policy.requires_elevated_confirmation:
        item["requires_elevated_confirmation"] = True

    conf = score_suggestion_confidence(
        retrieval_hit=True,  # rule-driven items are grounded in portfolio signals
        signal_strength=signal_strength,
        citation_count=1,
    )
    return apply_confidence_to_item(item, conf)


def build_action_items(
    *,
    stores: list[StoreRowOut],
    units: list[Organization],
    fingerprints: FingerprintOut,
    state: dict[str, Any],
) -> list[dict[str, Any]]:
    now = utcnow()
    unit_by_name = {u.name: u for u in units}
    items: list[dict[str, Any]] = []

    # DNA / product-gap updates — bulk-approvable when watch (not critical)
    for gap in fingerprints.product_gaps or []:
        if gap.signal_type not in {"critical", "watch"}:
            continue
        unit = unit_by_name.get(gap.store)
        if not unit:
            continue
        aid = _stable_id("dna", str(unit.id), gap.brand)
        critical = gap.signal_type == "critical"
        before = (
            f"{gap.brand} playbook still references last quarter's inventory mix "
            f"({gap.training_completion_pct:.0f}% training coverage)."
        )
        after = (
            f"Updated {gap.brand} objection + feature modules aligned to current "
            f"lot mix (projected coverage → {min(100, gap.training_completion_pct + 12):.0f}%)."
        )
        items.append(
            {
                "id": aid,
                "store_id": str(unit.id),
                "store_name": gap.store,
                "request_type": RequestType.DNA_UPDATE.value,
                "headline": f"Approve updated {gap.brand} module pack for {gap.store}",
                "reason_line": gap.pinpointer,
                "diff": {"before": before, "after": after},
                "preview_data": {
                    "brand": gap.brand,
                    "signal_type": gap.signal_type,
                    "gap_score": gap.gap_score,
                },
                "impact_estimate": {
                    "metric": "readiness",
                    "projected_value": 6.0 if critical else 3.5,
                    "timeframe": "30 days",
                    "label": (
                        f"Projected readiness lift: +{6 if critical else 3.5:g}% at "
                        f"{gap.store} within 30 days"
                    ),
                },
                "expires_at": (now + timedelta(days=5 if critical else 10)).isoformat(),
                "is_bulk_approvable": not critical,
                "impact_score": float(gap.gap_score),
                "alert_type": "DNA Staleness",
            }
        )

    # Module push for low-completion stores with peers above threshold
    strong = [s for s in stores if s.module_completion_pct >= 80]
    weak = [s for s in stores if s.module_completion_pct < 55 and s.active_new_hires > 0]
    if strong and weak:
        source = max(strong, key=lambda s: s.module_completion_pct)
        for target in weak[:4]:
            aid = _stable_id("push", str(source.dealership_id), str(target.dealership_id))
            items.append(
                {
                    "id": aid,
                    "store_id": str(target.dealership_id),
                    "store_name": target.dealership_name,
                    "request_type": RequestType.MODULE_PUSH.value,
                    "headline": (
                        f"Push financing-objection module from {source.dealership_name} "
                        f"to {target.dealership_name}"
                    ),
                    "reason_line": (
                        f"{target.dealership_name} is at {target.module_completion_pct:.0f}% "
                        f"completion while {source.dealership_name} runs the same module at "
                        f"{source.module_completion_pct:.0f}%."
                    ),
                    "diff": None,
                    "preview_data": {
                        "source_store": source.dealership_name,
                        "source_store_id": str(source.dealership_id),
                        "target_stores": [target.dealership_name],
                        "module_summary": (
                            "Financing objection handling — rate talk tracks, "
                            "payment bridge, and CSI close."
                        ),
                    },
                    "impact_estimate": {
                        "metric": "readiness",
                        "projected_value": 8.0,
                        "timeframe": "30 days",
                        "label": (
                            f"Projected readiness lift: +8% at {target.dealership_name} "
                            "within 30 days"
                        ),
                    },
                    "expires_at": (now + timedelta(days=7)).isoformat(),
                    "is_bulk_approvable": True,
                    "impact_score": 80 - target.module_completion_pct,
                    "alert_type": "Confidence Gap",
                }
            )

    # Budget suggestions — NEVER bulk-approvable
    for store in stores:
        if store.high_risk_dropoffs < 3 and store.module_completion_pct >= 50:
            continue
        aid = _stable_id("budget", str(store.dealership_id))
        current = 4_000
        suggested = 6_500
        items.append(
            {
                "id": aid,
                "store_id": str(store.dealership_id),
                "store_name": store.dealership_name,
                "request_type": RequestType.BUDGET_SUGGESTION.value,
                "headline": (
                    f"Reallocate coaching hours toward {store.dealership_name} this month"
                ),
                "reason_line": (
                    f"{store.high_risk_dropoffs} high-risk signals and "
                    f"{store.module_completion_pct:.0f}% completion suggest under-coaching."
                ),
                "diff": None,
                "preview_data": {
                    "rows": [
                        {
                            "label": "Manager coaching hours / week",
                            "before": current,
                            "after": suggested,
                            "unit": "usd",
                        },
                        {
                            "label": "Peer enablement budget share",
                            "before": 12,
                            "after": 18,
                            "unit": "pct",
                        },
                    ],
                    "simulator_note": "Aligned with What-If Simulator coaching-hours model.",
                },
                "impact_estimate": {
                    "metric": "turnover_risk",
                    "projected_value": -2.5,
                    "timeframe": "60 days",
                    "label": (
                        f"Projected turnover-risk reduction: −2.5 pts at "
                        f"{store.dealership_name} within 60 days"
                    ),
                },
                "expires_at": (now + timedelta(days=4)).isoformat(),
                "is_bulk_approvable": False,
                "impact_score": float(
                    store.high_risk_dropoffs * 10 + (70 - store.module_completion_pct)
                ),
                "alert_type": "Budget Reallocation",
            }
        )

    harnessed: list[dict[str, Any]] = []
    for raw in items:
        strength = min(1.0, max(0.35, float(raw.get("impact_score") or 50) / 100.0))
        enriched = _with_harness_fields(raw, signal_strength=strength)
        if enriched is not None:
            harnessed.append(enriched)

    applied = [_apply_action_state(i, state) for i in harnessed]

    pending = [i for i in applied if i["status"] == ActionStatus.PENDING.value]
    decided = [i for i in applied if i["status"] != ActionStatus.PENDING.value]

    pending_sorted = sort_action_queue(
        pending,
        get_expires_at=lambda i: parse_iso(i.get("expires_at")),
        get_impact=lambda i: float(i.get("impact_score") or 0),
        get_id=lambda i: i["id"],
        now=now,
    )
    decided_sorted = sorted(
        decided,
        key=lambda i: parse_iso(i.get("decided_at")) or parse_iso(i.get("expires_at")) or now,
        reverse=True,
    )
    return pending_sorted + decided_sorted
