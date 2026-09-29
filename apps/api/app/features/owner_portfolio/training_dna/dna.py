"""Company Information Manager catalog from live company_dna rows."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from app.features.company_dna.schemas import _coerce_competitors, _coerce_icp, _coerce_objections
from app.models.company_dna import CompanyDna
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization

from .algorithms import compute_freshness, customization_summary, stores_behind_master, utcnow
from .live import aware, dna_overall_pct, module_matches_text
from .types import DnaCategory, SuggestedActionRoute


def _join(parts: list[str]) -> str:
    return "\n".join(p.strip() for p in parts if p and str(p).strip())


def section_content(dna: CompanyDna, category: str) -> str:
    if category == DnaCategory.PRODUCT.value:
        vps = dna.value_propositions if isinstance(dna.value_propositions, list) else []
        vp_text = _join([str(x) for x in vps])
        return _join(
            [
                dna.product_description or "",
                dna.company_description or "",
                dna.company_one_pager or "",
                vp_text,
            ]
        )
    if category == DnaCategory.PERSONA.value:
        icp = _coerce_icp(dna.icp_profile)
        roles = dna.prospect_roles if isinstance(dna.prospect_roles, list) else []
        return _join(
            [
                dna.icp_description or "",
                icp.get("description") or "",
                icp.get("buyer_role") or "",
                _join([str(x) for x in icp.get("pain_points") or []]),
                _join([str(x) for x in roles]),
            ]
        )
    if category == DnaCategory.OBJECTION.value:
        obs = _coerce_objections(dna.objections_profile)
        if not obs:
            legacy = (
                dna.ai_generated_objections if isinstance(dna.ai_generated_objections, list) else []
            )
            lines = []
            for item in legacy:
                if isinstance(item, dict):
                    lines.append(str(item.get("objection") or item.get("text") or "").strip())
                else:
                    lines.append(str(item).strip())
            return _join(lines)
        return _join(
            [
                f"{o.get('text') or ''}"
                + (f" — {o.get('ai_response')}" if o.get("ai_response") else "")
                for o in obs
            ]
        )
    if category == DnaCategory.COMPETITIVE.value:
        comps = _coerce_competitors(dna.competitors_profile)
        return _join(
            [
                _join(
                    [
                        c.get("name") or "",
                        c.get("positioning") or "",
                        c.get("our_differentiator") or "",
                    ]
                )
                for c in comps
            ]
        )
    return ""


_SECTION_META: list[tuple[str, str]] = [
    (DnaCategory.PRODUCT.value, "Product, offer, and value propositions"),
    (DnaCategory.PERSONA.value, "ICP and buyer personas"),
    (DnaCategory.OBJECTION.value, "Objections and talk tracks"),
    (DnaCategory.COMPETITIVE.value, "Competitive positioning"),
]


def _store_customizations(
    units: list[Organization],
    *,
    dna_map: dict[UUID, CompanyDna],
    category: str,
    master_edited_at: Optional[datetime],
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for unit in units:
        dna = dna_map.get(unit.id)
        text = section_content(dna, category) if dna else ""
        edited = (
            aware(getattr(dna, "updated_at", None) or getattr(dna, "dna_built_at", None))
            if dna
            else None
        )
        rows.append(
            {
                "store_id": str(unit.id),
                "store_name": unit.name,
                "is_customized": bool(text),
                "customized_at": edited.isoformat() if edited else None,
                "customized_by": None,
                "behind_master": False,
                "drift_reason": None,
            }
        )
    if master_edited_at is not None:
        drifted = {
            d["store_id"]: d for d in stores_behind_master(rows, master_edited_at=master_edited_at)
        }
        for row in rows:
            d = drifted.get(row["store_id"])
            if d:
                row["behind_master"] = True
                row["drift_reason"] = d.get("drift_reason")
    return rows


def build_dna_items(
    *,
    units: list[Organization],
    state: dict[str, Any],
    dna_map: dict[UUID, CompanyDna] | None = None,
    modules: list[HatchModule] | None = None,
    group_name: str = "",
) -> list[dict[str, Any]]:
    _ = group_name
    _ = state
    now = utcnow()
    dna_map = dna_map or {}
    modules = modules or []
    items: list[dict[str, Any]] = []

    for category, title in _SECTION_META:
        filled: list[tuple[Organization, CompanyDna, str, datetime]] = []
        weak_health = False
        for unit in units:
            dna = dna_map.get(unit.id)
            if not dna:
                continue
            text = section_content(dna, category)
            edited = aware(getattr(dna, "updated_at", None) or getattr(dna, "dna_built_at", None))
            overall = dna_overall_pct(dna)
            if overall is not None and overall < 40:
                weak_health = True
            if text and edited:
                filled.append((unit, dna, text, edited))
            elif text:
                filled.append((unit, dna, text, now))

        if not filled:
            status, reason = compute_freshness(
                last_edited_at=None,
                has_content=False,
                now=now,
            )
            customs = _store_customizations(
                units,
                dna_map=dna_map,
                category=category,
                master_edited_at=None,
            )
            item_id = f"dna_{category}"
            items.append(
                {
                    "id": item_id,
                    "category": category,
                    "title": title,
                    "content": "",
                    "freshness_status": status,
                    "freshness_reason": reason,
                    "last_edited_at": None,
                    "last_edited_by": None,
                    "store_customizations": customs,
                    "customization_summary": customization_summary(customs),
                    "version_history": [],
                    "is_gap": True,
                    "modules_referencing": 0,
                    "pending_approval": None,
                    "behind_master_count": 0,
                }
            )
            continue

        filled.sort(key=lambda row: row[3], reverse=True)
        master_unit, master_dna, content, last_edited_at = filled[0]
        item_id = f"dna_{category}"

        signal_detail = None
        signal_at = None
        overall = dna_overall_pct(master_dna)
        if overall is not None and overall < 40:
            signal_detail = (
                f"Company Information overall health is {overall:.0f}% (below the 40% floor)"
            )
            signal_at = last_edited_at
        elif weak_health:
            signal_detail = "At least one rooftop in this section has DNA health below 40%"
            signal_at = last_edited_at

        status, reason = compute_freshness(
            last_edited_at=last_edited_at,
            has_content=True,
            signal_detail=signal_detail,
            signal_detected_at=signal_at,
            now=now,
        )

        customs = _store_customizations(
            units,
            dna_map=dna_map,
            category=category,
            master_edited_at=last_edited_at,
        )
        refs = sum(1 for m in modules if module_matches_text(m, title + " " + content[:240]))

        pending_approval = None
        if status == "stale" and reason and reason.get("type") == "signal_based":
            pending_approval = {
                "route": SuggestedActionRoute.BRIEFING_APPROVALS.value,
                "href": "/owner/briefing?tab=actions",
                "label": "Approve Suggested Update",
                "reason": "Agent drafted a DNA update — approve in Agent Briefing, not here.",
            }

        items.append(
            {
                "id": item_id,
                "category": category,
                "title": title,
                "content": content,
                "freshness_status": status,
                "freshness_reason": reason,
                "last_edited_at": last_edited_at.isoformat(),
                "last_edited_by": master_unit.name,
                "store_customizations": customs,
                "customization_summary": customization_summary(customs),
                "version_history": [
                    {
                        "version_id": f"{item_id}_current",
                        "edited_at": last_edited_at.isoformat(),
                        "edited_by": master_unit.name,
                        "change_summary": "Current Company Information",
                        "content_snapshot": content,
                    }
                ],
                "is_gap": False,
                "modules_referencing": refs,
                "pending_approval": pending_approval,
                "behind_master_count": sum(1 for c in customs if c.get("behind_master")),
            }
        )

    return items


def dna_summary(items: list[dict[str, Any]]) -> dict[str, Any]:
    from .algorithms import count_by_category, portfolio_freshness_pct

    counts = count_by_category(items, get_category=lambda i: i["category"])
    fresh = portfolio_freshness_pct(items, get_status=lambda i: i["freshness_status"])
    return {
        "counts_by_category": counts,
        **fresh,
        "headline": (
            f"{fresh['freshness_pct']}% current"
            + (
                f", {fresh['stale_count'] + fresh['aging_count']} flagged"
                if (fresh["stale_count"] + fresh["aging_count"])
                else ""
            )
        ),
    }
