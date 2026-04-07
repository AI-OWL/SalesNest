"""
Merge org Company DNA sector + objections into training session metadata for voice injection.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.sector.sector_registry import (
    infer_sector_id_from_industry_text,
    sector_label_for_session_metadata,
)
from app.models.company_dna import CompanyDna
from app.models.profiles import Profile


def _objection_strings_from_ai_field(raw: Any) -> List[str]:
    if not raw:
        return []
    out: List[str] = []
    if isinstance(raw, list):
        for item in raw[:20]:
            if isinstance(item, dict):
                t = item.get("objection") or item.get("text")
                if t:
                    out.append(str(t).strip())
            elif isinstance(item, str) and item.strip():
                out.append(item.strip())
    return [x for x in out if x]


def _compact_company_dna_for_voice(dna: CompanyDna) -> Dict[str, Any]:
    roles = dna.prospect_roles or []
    role_terms: List[str] = []
    if isinstance(roles, list):
        role_terms = [str(r).strip() for r in roles if str(r).strip()][:15]

    objections = _objection_strings_from_ai_field(dna.ai_generated_objections)

    block: Dict[str, Any] = {}
    if objections:
        block["known_objections"] = objections
        block["common_objections"] = objections
    if role_terms:
        block["custom_terminology"] = role_terms
    return block


def sector_enrichment_patch_for_organization(organization_id: UUID) -> Dict[str, Any]:
    """
    Keys to merge into session_metadata: sector_id, sector_label, company_dna (compact).
    Empty dict if no DNA or no resolvable sector.
    """
    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if not dna:
            return {}

        sector_raw = (dna.sector_id or "").strip()
        if not sector_raw:
            inferred = infer_sector_id_from_industry_text(dna.industry)
            if inferred:
                sector_raw = inferred
        if not sector_raw:
            return {}

        patch: Dict[str, Any] = {
            "sector_id": sector_raw,
            "sector_label": sector_label_for_session_metadata(sector_raw),
        }
        compact = _compact_company_dna_for_voice(dna)
        if compact:
            patch["company_dna"] = compact
        return patch


def resolve_organization_id_for_user(user_id: str) -> Optional[UUID]:
    try:
        uid = UUID(str(user_id).strip())
    except ValueError:
        return None
    with get_db_session() as db:
        prof = db.query(Profile).filter(Profile.id == uid).first()
        if not prof or not prof.organization_id:
            return None
        return prof.organization_id


def apply_sector_enrichment_to_metadata(
    user_id: str,
    base_metadata: Optional[Dict[str, Any]],
    *,
    organization_id: Optional[UUID] = None,
) -> Dict[str, Any]:
    """
    Shallow-copy base metadata and add sector_id / sector_label / company_dna from org DNA
    when those keys are not already set (caller wins).
    """
    out: Dict[str, Any] = dict(base_metadata or {})
    oid = organization_id or resolve_organization_id_for_user(user_id)
    if not oid:
        return out

    patch = sector_enrichment_patch_for_organization(oid)
    for key, val in patch.items():
        if val is not None and key not in out:
            out[key] = val
    return out
