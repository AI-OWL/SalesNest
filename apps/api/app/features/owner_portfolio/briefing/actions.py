"""Generate Action Items & Approvals queue from live LMS and Company Information."""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from app.ai_harness import (
    apply_confidence_to_item,
    resolve_bulk_policy,
    score_suggestion_confidence,
)
from app.features.owner_portfolio.schemas import StoreRowOut
from app.models.company_dna import CompanyDna
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization

from .algorithms import parse_iso, sort_action_queue, utcnow
from .state import action_state
from .types import ActionStatus, RequestType


def _stable_id(*parts: str) -> str:
    raw = "|".join(parts)
    return "ai_" + hashlib.sha256(raw.encode()).hexdigest()[:16]


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if getattr(dt, "tzinfo", None) is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _apply_action_state(raw: dict[str, Any], state: dict[str, Any]) -> dict[str, Any]:
    st = action_state(state, raw["id"])
    status = st.get("status") or ActionStatus.PENDING.value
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
    policy = resolve_bulk_policy(
        request_type=str(item.get("request_type") or ""),
        claimed_bulk_approvable=bool(item.get("is_bulk_approvable")),
        item=item,
    )
    item = {**item, "is_bulk_approvable": policy.is_bulk_approvable}
    if policy.requires_elevated_confirmation:
        item["requires_elevated_confirmation"] = True

    conf = score_suggestion_confidence(
        retrieval_hit=True,
        signal_strength=signal_strength,
        citation_count=1,
    )
    return apply_confidence_to_item(item, conf)


def _dna_pct(dna: CompanyDna | None) -> float | None:
    if not dna or not isinstance(dna.health_scores, dict):
        return None
    try:
        val = dna.health_scores.get("overall")
        return float(val) if val is not None else None
    except (TypeError, ValueError):
        return None


def _completed_modules_by_org(
    db: Session, org_ids: list[UUID]
) -> dict[UUID, list[tuple[UUID, str, str | None]]]:
    if not org_ids:
        return {}
    rows = (
        db.query(
            HatchEnrollment.organization_id,
            HatchModule.id,
            HatchModule.title,
            HatchModule.description,
        )
        .join(HatchModuleProgress, HatchModuleProgress.enrollment_id == HatchEnrollment.id)
        .join(HatchModule, HatchModule.id == HatchModuleProgress.module_id)
        .filter(
            HatchEnrollment.organization_id.in_(org_ids),
            HatchModuleProgress.status == "completed",
        )
        .all()
    )
    out: dict[UUID, dict[UUID, tuple[str, str | None]]] = {oid: {} for oid in org_ids}
    for org_id, mid, title, desc in rows:
        out.setdefault(org_id, {})[mid] = (title or "Untitled module", desc)
    return {oid: [(mid, t, d) for mid, (t, d) in mods.items()] for oid, mods in out.items()}


def build_action_items(
    *,
    db: Session,
    stores: list[StoreRowOut],
    units: list[Organization],
    dna_map: dict[UUID, CompanyDna],
    state: dict[str, Any],
) -> list[dict[str, Any]]:
    now = utcnow()
    items: list[dict[str, Any]] = []

    for unit in units:
        dna = dna_map.get(unit.id)
        if not dna:
            continue
        overall = _dna_pct(dna)
        updated = _aware(getattr(dna, "updated_at", None) or getattr(dna, "dna_built_at", None))
        days_ago = max(0, (now - updated).days) if updated else None
        weak = overall is not None and overall < 40
        stale = days_ago is not None and days_ago > 30
        if not (weak or stale):
            continue
        aid = _stable_id("dna", str(unit.id))
        if weak:
            before = f"Company Information overall health is {overall:.0f}%."
            after = f"Refresh DNA content for {unit.name} until overall health is at least 40%."
            reason = f"DNA health is {overall:.0f}% (below the 40% floor)."
            score = max(40.0, 80.0 - (overall or 0))
        else:
            before = f"Company Information was last updated {days_ago} days ago."
            after = f"Update the {unit.name} DNA profile so training matches current reality."
            reason = f"DNA has not been updated in {days_ago} days."
            score = min(90.0, float(days_ago or 30))
        items.append(
            {
                "id": aid,
                "store_id": str(unit.id),
                "store_name": unit.name,
                "request_type": RequestType.DNA_UPDATE.value,
                "headline": f"Refresh Company Information for {unit.name}",
                "reason_line": reason,
                "diff": {"before": before, "after": after},
                "preview_data": {
                    "overall": overall,
                    "days_ago": days_ago,
                    "missing": False,
                },
                "impact_estimate": {
                    "metric": "dna_health",
                    "projected_value": float(overall or 0),
                    "timeframe": "current",
                    "label": reason,
                },
                "expires_at": (now + timedelta(days=10)).isoformat(),
                "raised_at": (updated or now).isoformat(),
                "is_bulk_approvable": not weak,
                "impact_score": score,
                "alert_type": "DNA Staleness",
            }
        )

    org_ids = [u.id for u in units]
    completed = _completed_modules_by_org(db, org_ids)
    strong = [s for s in stores if s.module_completion_pct >= 80]
    weak = [s for s in stores if s.module_completion_pct < 55 and s.active_new_hires > 0]
    if strong and weak:
        source = max(strong, key=lambda s: s.module_completion_pct)
        source_mods = completed.get(source.dealership_id, [])
        if source_mods:
            for target in weak[:4]:
                done_ids = {mid for mid, _, _ in completed.get(target.dealership_id, [])}
                missing = [
                    (mid, title, desc) for mid, title, desc in source_mods if mid not in done_ids
                ]
                if not missing:
                    continue
                mid, title, desc = missing[0]
                aid = _stable_id(
                    "push", str(source.dealership_id), str(target.dealership_id), str(mid)
                )
                gap = round(source.module_completion_pct - target.module_completion_pct, 1)
                items.append(
                    {
                        "id": aid,
                        "store_id": str(target.dealership_id),
                        "store_name": target.dealership_name,
                        "request_type": RequestType.MODULE_PUSH.value,
                        "headline": (
                            f'Share "{title}" from {source.dealership_name} '
                            f"with {target.dealership_name}"
                        ),
                        "reason_line": (
                            f"{target.dealership_name} is at {target.module_completion_pct:.0f}% "
                            f"module completion vs {source.dealership_name} at "
                            f"{source.module_completion_pct:.0f}%. "
                            f'"{title}" is complete at the source store and not at the target.'
                        ),
                        "diff": None,
                        "preview_data": {
                            "source_store": source.dealership_name,
                            "source_store_id": str(source.dealership_id),
                            "target_stores": [target.dealership_name],
                            "module_id": str(mid),
                            "module_summary": (desc or title)[:240],
                        },
                        "impact_estimate": {
                            "metric": "completion_gap",
                            "projected_value": gap,
                            "timeframe": "current",
                            "label": (
                                f"{target.dealership_name} is {gap:g} points behind "
                                f"{source.dealership_name} on module completion"
                            ),
                        },
                        "expires_at": (now + timedelta(days=7)).isoformat(),
                        "raised_at": now.isoformat(),
                        "is_bulk_approvable": True,
                        "impact_score": gap,
                        "alert_type": "Module gap",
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
