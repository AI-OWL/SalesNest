"""Orchestrate Training & Company Information payload + owner mutations."""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.features.auth.context import AuthContext
from app.features.owner_portfolio.tenancy import (
    list_child_dealerships,
    scope_units,
    selected_unit_id,
)
from app.models.organizations import Organization

from .algorithms import (
    inline_diff_tokens,
    sort_dna_by_urgency,
    sort_modules_flagged_first,
    sort_objections_weakest_first,
    utcnow,
)
from .dna import build_dna_items, dna_summary
from .live import load_dna_map, load_lms
from .modules import build_modules, modules_summary
from .objections import build_heatmap, build_objection_categories, cell_detail, objections_summary
from .state import append_audit, load_state, record_restore, save_state


def _group(db: Session, auth: AuthContext) -> Organization:
    from app.features.owner_portfolio.service import ensure_group

    return ensure_group(db, auth)


def _assemble(db: Session, auth: AuthContext) -> tuple:
    group = _group(db, auth)
    state = load_state(group)
    all_units = list_child_dealerships(db, group.id)
    units = scope_units(all_units, selected_unit_id(db, auth, group.id))
    dna_map = load_dna_map(db, units)
    lms = load_lms(db, units)
    return group, state, units, dna_map, lms


def training_dna_payload(db: Session, auth: AuthContext) -> dict[str, Any]:
    group, state, units, dna_map, lms = _assemble(db, auth)
    now = utcnow()

    dna_items = build_dna_items(
        units=units,
        state=state,
        dna_map=dna_map,
        modules=lms.modules,
        group_name=group.name,
    )
    dna_items = sort_dna_by_urgency(
        dna_items,
        get_status=lambda i: i["freshness_status"],
        get_reason_type=lambda i: (i.get("freshness_reason") or {}).get("type"),
        get_title=lambda i: i["title"],
    )

    modules = build_modules(units=units, lms=lms)
    modules = sort_modules_flagged_first(
        modules,
        get_flagged=lambda m: bool(m.get("flagged_for_review")),
        get_unadopted=lambda m: bool(m.get("unadopted")),
        get_pass_rate=lambda m: float(m.get("avg_roleplay_pass_rate") or 0),
        get_title=lambda m: m["title"],
    )

    objections = build_objection_categories(
        units=units, dna_map=dna_map, lms=lms, module_items=modules
    )
    by_name = {c["name"].lower(): c["id"] for c in objections}
    for mod in modules:
        related = mod.get("related_objection_name")
        if related and str(related).lower() in by_name:
            mod["related_objection_category_id"] = by_name[str(related).lower()]
    objections_sorted = sort_objections_weakest_first(
        objections,
        get_avg=lambda c: float(c.get("portfolio_avg_pass_rate") or 0),
        get_weak_stores=lambda c: int(c.get("weak_store_count") or 0),
        get_name=lambda c: c["name"],
    )
    heatmap = build_heatmap(categories=objections, units=units)

    stores_out = [
        {
            "id": str(u.id),
            "name": u.name,
            "brand": getattr(u, "brand", None),
            "region": getattr(u, "location_region", None),
            "city": getattr(u, "location_city", None),
        }
        for u in units
    ]

    dna_sum = dna_summary(dna_items)
    mod_sum = modules_summary(modules)
    obj_sum = objections_summary(objections)

    return {
        "group_name": group.name,
        "as_of": now.isoformat(),
        "stores": stores_out,
        "dna": {
            "summary": dna_sum,
            "items": dna_items,
        },
        "modules": {
            "summary": mod_sum,
            "items": modules,
            "filter_options": {
                "objection_types": sorted(
                    {
                        str((m.get("tags") or {}).get("objection_type") or "")
                        for m in modules
                        if (m.get("tags") or {}).get("objection_type")
                    }
                ),
                "product_lines": sorted(
                    {
                        str((m.get("tags") or {}).get("product_line") or "")
                        for m in modules
                        if (m.get("tags") or {}).get("product_line")
                    }
                ),
                "onboarding_stages": sorted(
                    {
                        str((m.get("tags") or {}).get("onboarding_stage") or "")
                        for m in modules
                        if (m.get("tags") or {}).get("onboarding_stage")
                    }
                ),
            },
        },
        "objections": {
            "summary": obj_sum,
            "categories": objections_sorted,
            "heatmap": heatmap,
        },
        "flagged_stale_count": int(dna_sum.get("stale_count") or 0)
        + int(dna_sum.get("aging_count") or 0),
        "modules_flagged_count": int(mod_sum.get("flagged_count") or 0),
    }


def restore_dna_version(
    db: Session,
    auth: AuthContext,
    item_id: str,
    *,
    version_id: str,
    confirmed: bool = False,
) -> dict[str, Any]:
    """
    Queue a version restore via Agent Briefing approval semantics.
    Requires confirmed=True (UI confirmation step). Persists restore marker
    and returns updated payload; does not silently rewrite master content.
    """
    if not confirmed:
        raise HTTPException(
            status_code=400,
            detail="Restore requires confirmation. Set confirmed=true after the confirm step.",
        )

    group, state, units, dna_map, lms = _assemble(db, auth)
    items = build_dna_items(
        units=units,
        state=state,
        dna_map=dna_map,
        modules=lms.modules,
        group_name=group.name,
    )
    item = next((i for i in items if i["id"] == item_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="DNA item not found")
    version = next(
        (v for v in item.get("version_history") or [] if v["version_id"] == version_id),
        None,
    )
    if not version:
        raise HTTPException(status_code=404, detail="Version not found")

    record_restore(state, dna_item_id=item_id, version_id=version_id)
    append_audit(
        state,
        owner_id=auth.user_id,
        kind="dna_restore",
        action="restore_requested",
        target_id=item_id,
        payload={
            "version_id": version_id,
            "note": (
                "Restore recorded. Final content publish should flow through "
                "Agent Briefing → Action Items & Approvals."
            ),
        },
    )
    save_state(db, group, state)
    return training_dna_payload(db, auth)


def dna_version_diff(
    db: Session,
    auth: AuthContext,
    item_id: str,
    *,
    from_version_id: str,
    to_version_id: str,
) -> dict[str, Any]:
    group, state, units, dna_map, lms = _assemble(db, auth)
    items = build_dna_items(
        units=units,
        state=state,
        dna_map=dna_map,
        modules=lms.modules,
        group_name=group.name,
    )
    item = next((i for i in items if i["id"] == item_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="DNA item not found")
    versions = {v["version_id"]: v for v in item.get("version_history") or []}
    left = versions.get(from_version_id)
    right = versions.get(to_version_id)
    if not left or not right:
        raise HTTPException(status_code=404, detail="Version not found")
    before = str(left.get("content_snapshot") or "")
    after = str(right.get("content_snapshot") or "")
    return {
        "item_id": item_id,
        "from_version_id": from_version_id,
        "to_version_id": to_version_id,
        "before": before,
        "after": after,
        "tokens": inline_diff_tokens(before, after),
    }


def objection_cell(
    db: Session,
    auth: AuthContext,
    category_id: str,
    store_id: str,
) -> dict[str, Any]:
    group, _state, units, dna_map, lms = _assemble(db, auth)
    modules = build_modules(units=units, lms=lms)
    categories = build_objection_categories(
        units=units, dna_map=dna_map, lms=lms, module_items=modules
    )
    detail = cell_detail(categories=categories, category_id=category_id, store_id=store_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Heatmap cell not found")
    return detail
