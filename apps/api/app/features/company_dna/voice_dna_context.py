"""
Company Information context for Training Hub voice practice.

Grounds prospect bots in what the trainee's company sells, who they sell to,
and typical objections — without the bot adopting the employer identity.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.dna_generation_context import get_wire_for_org
from app.features.playground.dna_focus import (
    PlaygroundFocusArea,
    focus_areas_from_wire,
    focus_dna_context,
)
from app.models.company_dna import CompanyDna
from app.models.profiles import Profile

_VOICE_DNA_MAX = 3500
_FOCUS_DNA_MAX = 1800


def _clip(text: str, limit: int) -> str:
    t = " ".join((text or "").split())
    if len(t) <= limit:
        return t
    return t[: limit - 1].rstrip() + "…"


def company_dna_row_to_voice_dict(dna: CompanyDna) -> Dict[str, Any]:
    """Structured DNA fields for sector / persona voice injection."""
    objections: List[str] = []
    for item in dna.objections_profile or []:
        if isinstance(item, dict) and item.get("text"):
            objections.append(str(item["text"]).strip())
        elif isinstance(item, str) and item.strip():
            objections.append(item.strip())
    for item in dna.ai_generated_objections or []:
        if isinstance(item, dict) and item.get("objection"):
            objections.append(str(item["objection"]).strip())

    competitors: List[str] = []
    for item in dna.competitors_profile or []:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        pos = str(item.get("positioning") or "").strip()
        diff = str(item.get("our_differentiator") or "").strip()
        line = name
        if pos:
            line += f" ({pos[:120]})"
        if diff:
            line += f" — rep may cite: {diff[:120]}"
        competitors.append(line)

    value_props = [str(v).strip() for v in (dna.value_propositions or []) if str(v).strip()]
    icp = dna.icp_profile if isinstance(dna.icp_profile, dict) else {}
    pains = [str(p).strip() for p in (icp.get("pain_points") or []) if str(p).strip()]

    return {
        "company_name": (dna.company_name or "").strip(),
        "industry": (dna.industry or "").strip(),
        "icp_description": (dna.icp_description or icp.get("description") or "").strip(),
        "sales_methodology": (dna.sales_methodology or "").strip(),
        "product_description": (dna.product_description or "").strip(),
        "pricing_context": (dna.pricing_context or "").strip(),
        "value_propositions": value_props[:6],
        "objections": objections[:8],
        "competitors": competitors[:4],
        "pain_points": pains[:6],
        "deal_size_avg": dna.deal_size_avg,
        "sales_cycle_days": dna.sales_cycle_days,
    }


def _resolve_focus_area(wire, focus_area_id: Optional[str]) -> Optional[PlaygroundFocusArea]:
    if not focus_area_id:
        return None
    fid = str(focus_area_id).strip()
    for area in focus_areas_from_wire(wire):
        if area.id == fid:
            return area
    return None


def build_voice_dna_digest(
    organization_id: UUID,
    *,
    focus_area_id: Optional[str] = None,
    scenario_focus_ids: Optional[List[str]] = None,
) -> str:
    """
    Prompt block describing the sales rep's company for voice role-play realism.
    """
    try:
        wire = get_wire_for_org(organization_id)
    except Exception:
        return ""

    if not (wire.company_name or wire.product_description or wire.objections):
        return ""

    parts: List[str] = []
    company = (wire.company_name or "").strip()
    if company:
        parts.append(f"Company (rep's employer): {company}")
    if wire.industry:
        parts.append(f"Industry: {wire.industry}")
    if wire.product_description:
        parts.append(f"Product / offer: {_clip(wire.product_description, 600)}")
    if wire.icp and ((wire.icp.description or "").strip() or (wire.icp.buyer_role or "").strip()):
        icp_line = (wire.icp.buyer_role or wire.icp.description or "").strip()
        parts.append(f"Typical buyer (ICP): {_clip(icp_line, 400)}")
    if wire.sales_methodology:
        parts.append(f"Sales methodology: {_clip(wire.sales_methodology, 300)}")

    values = [str(v).strip() for v in (wire.value_propositions or []) if str(v).strip()]
    if values:
        parts.append(
            "Value props the rep may reference:\n" + "\n".join(f"- {v}" for v in values[:5])
        )

    objs = [o.text.strip() for o in (wire.objections or []) if (o.text or "").strip()]
    if objs:
        parts.append(
            "Known objections (raise naturally when relevant):\n"
            + "\n".join(f'- "{o}"' for o in objs[:6])
        )

    comps = [c for c in (wire.competitors or []) if (c.name or "").strip()]
    if comps:
        comp_lines = []
        for comp in comps[:3]:
            line = comp.name.strip()
            if (comp.positioning or "").strip():
                line += f" — {comp.positioning.strip()[:100]}"
            comp_lines.append(f"- {line}")
        parts.append("Competitors the rep may mention:\n" + "\n".join(comp_lines))

    if (wire.pricing_context or "").strip():
        parts.append(f"Pricing context: {_clip(wire.pricing_context, 300)}")

    focus_id = focus_area_id
    if not focus_id and scenario_focus_ids:
        focus_id = next((str(x).strip() for x in scenario_focus_ids if str(x).strip()), None)
    area = _resolve_focus_area(wire, focus_id)
    if area:
        slice_text = focus_dna_context(wire, area)
        if slice_text:
            parts.append(f"Practice focus ({area.label}):\n{_clip(slice_text, _FOCUS_DNA_MAX)}")

    if not parts:
        return ""

    body = "\n".join(parts)
    if len(body) > _VOICE_DNA_MAX:
        body = body[: _VOICE_DNA_MAX - 1] + "…"

    return (
        "## Company Information (the sales rep's employer — NOT your identity)\n"
        "The human trainee works for this company. You are their customer or prospect.\n"
        "Use this only to ask realistic questions, objections, and comparisons.\n"
        "Never say you work for this company or pitch their product.\n\n" + body
    )


def stamp_voice_dna_metadata(
    metadata: dict,
    organization_id: Optional[UUID],
    *,
    focus_area_id: Optional[str] = None,
    scenario_focus_ids: Optional[List[str]] = None,
) -> dict:
    """Attach Company Information digest to training session metadata for voice bots."""
    meta = dict(metadata or {})
    if focus_area_id:
        meta["dna_focus_id"] = focus_area_id
    if organization_id is None:
        return meta

    fid = focus_area_id or meta.get("dna_focus_id")
    sids = scenario_focus_ids or meta.get("scenario_focus_ids")
    digest = build_voice_dna_digest(
        organization_id,
        focus_area_id=str(fid).strip() if fid else None,
        scenario_focus_ids=list(sids) if isinstance(sids, list) else None,
    )
    if digest:
        meta["dna_context_digest"] = digest
        meta["has_company_dna"] = True
    return meta


def organization_id_for_user(user_id: UUID) -> Optional[UUID]:
    with get_db_session() as db:
        prof = db.query(Profile).filter(Profile.id == user_id).first()
        if prof and prof.organization_id:
            from app.features.auth.store_access import active_org_id

            return active_org_id(prof, db)
    return None


def ensure_voice_dna_in_metadata(
    metadata: dict,
    user_id: UUID,
    *,
    organization_id: Optional[UUID] = None,
) -> dict:
    """Runtime fallback: stamp DNA digest when session was created without it."""
    meta = dict(metadata or {})
    if meta.get("dna_context_digest"):
        return meta
    org_id = organization_id or organization_id_for_user(user_id)
    if not org_id:
        return meta
    return stamp_voice_dna_metadata(
        meta,
        org_id,
        focus_area_id=meta.get("dna_focus_id"),
        scenario_focus_ids=meta.get("scenario_focus_ids"),
    )


def load_voice_dna_dict_for_user(user_id: UUID) -> tuple[str, Optional[Dict[str, Any]]]:
    """Return (industry_context_id, dna_dict) for voice persona backstory injection."""
    try:
        uid = UUID(str(user_id))
    except ValueError:
        return "automobile", None

    with get_db_session() as db:
        prof = db.query(Profile).filter(Profile.id == uid).first()
        if not prof:
            return "automobile", None
        od = prof.onboarding_data or {}
        iid = str(od.get("industry_context") or "automobile").strip().lower() or "automobile"
        if not prof.organization_id:
            return iid, None
        from app.features.auth.store_access import active_org_id

        dna = (
            db.query(CompanyDna)
            .filter(CompanyDna.organization_id == active_org_id(prof, db))
            .first()
        )
        if not dna:
            return iid, None
        return iid, company_dna_row_to_voice_dict(dna)
