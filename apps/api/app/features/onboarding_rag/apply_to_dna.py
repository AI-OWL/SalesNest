"""Write grounded RAG autofill values into Company Information.

The wizard payload is built on the client from whatever AutofillMap snapshot it
saw. complete-team re-reads the session map and fills any block the client left
empty, so a PDF that already answered a question is not asked again.
"""

from __future__ import annotations

from typing import Any, Dict, Iterable, Optional
from uuid import UUID

# RAG field key -> (payload block attr, key inside that block)
_BLOCK_MAP: Dict[str, tuple[str, str]] = {
    "company_setup.market_niche": ("company_identity", "market_niche"),
    "company_setup.market_niche_detail": ("company_identity", "market_niche_detail"),
    "company_setup.industry_detail": ("company_identity", "industry_detail"),
    "products.one_line_pitch": ("what_you_sell_block", "one_line_pitch"),
    "products.core_product_service": ("what_you_sell_block", "core_product"),
    "products.key_features_or_differentiators": ("what_you_sell_block", "key_features"),
    "products.deal_economics": ("what_you_sell_block", "deal_economics"),
    "products.top_competitors": ("what_you_sell_block", "top_competitors"),
    "products.pricing_model": ("what_you_sell_block", "pricing_model"),
    "sales_process.acv_deal_size": ("what_you_sell_block", "acv_deal_size"),
    "sales_process.sales_cycle_length": ("what_you_sell_block", "sales_cycle_length"),
    "icp.ideal_customer_profile": ("icp_block", "ideal_customer_profile"),
    "icp.primary_buyer_persona": ("icp_block", "primary_buyer_persona"),
    "icp.primary_buyer_role": ("icp_block", "primary_buyer_role"),
    "icp.pain_points": ("icp_block", "pain_points"),
    "icp.common_objections": ("icp_block", "common_objections"),
    "icp.trigger_events": ("icp_block", "trigger_events"),
    "sales_team.team_structure": ("sales_team_block", "team_structure"),
    "sales_team.geography": ("sales_team_block", "geography_markets"),
    "sales_process.sales_motion": ("sales_process_block", "sales_motion"),
    "sales_process.scripts_and_closing": ("sales_process_block", "scripts_and_closing"),
    "training.top_performer_description": ("great_looks_block", "top_performer_description"),
    "training.key_metrics": ("great_looks_block", "key_metrics"),
    "training.new_hire_failure_reasons": ("great_looks_block", "new_hire_failure_reasons"),
    "communication.core_values": ("culture_block", "core_values"),
    "communication.day_one_pride": ("culture_block", "day_one_pride"),
    "communication.off_limits_topics": ("culture_block", "off_limits"),
    "company_setup.additional_notes": ("company_identity", "additional_notes"),
}

_SCALAR_FALLBACKS = {
    "organization_name": (
        "company_setup.organization_name",
        "company_setup.organization_name_detail",
    ),
    "industry": (
        "company_setup.industry_description",
        "company_setup.industry_detail",
        "company_setup.market_niche",
    ),
    "what_selling": (
        "products.one_line_pitch",
        "products.core_product_service",
    ),
}


def autofill_text(fields: Optional[Dict[str, Any]], key: str) -> str:
    if not isinstance(fields, dict):
        return ""
    payload = fields.get(key)
    if not isinstance(payload, dict):
        return ""
    if str(payload.get("autofill") or "") == "conflict":
        return ""
    value = payload.get("value")
    if isinstance(value, list):
        return "\n".join(str(item).strip() for item in value if str(item).strip())
    return str(value or "").strip()


def _block_copy(raw: Any) -> Dict[str, Any]:
    return dict(raw) if isinstance(raw, dict) else {}


def enrich_complete_team_fields(
    *,
    organization_name: str,
    industry: str,
    what_selling: str,
    company_identity: Optional[Dict[str, Any]],
    what_you_sell_block: Optional[Dict[str, Any]],
    icp_block: Optional[Dict[str, Any]],
    great_looks_block: Optional[Dict[str, Any]],
    culture_block: Optional[Dict[str, Any]],
    sales_team_block: Optional[Dict[str, Any]],
    sales_process_block: Optional[Dict[str, Any]],
    fields: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    """Fill empty complete-team answers from the session AutofillMap."""
    blocks = {
        "company_identity": _block_copy(company_identity),
        "what_you_sell_block": _block_copy(what_you_sell_block),
        "icp_block": _block_copy(icp_block),
        "great_looks_block": _block_copy(great_looks_block),
        "culture_block": _block_copy(culture_block),
        "sales_team_block": _block_copy(sales_team_block),
        "sales_process_block": _block_copy(sales_process_block),
    }
    for field_key, (block_name, block_key) in _BLOCK_MAP.items():
        text = autofill_text(fields, field_key)
        if not text:
            continue
        current = blocks[block_name].get(block_key)
        if current is None or not str(current).strip():
            blocks[block_name][block_key] = text

    def _first(keys: Iterable[str]) -> str:
        for key in keys:
            text = autofill_text(fields, key)
            if text:
                return text
        return ""

    name = (organization_name or "").strip()
    if not name or name.lower() in {"company", "my company"}:
        name = _first(_SCALAR_FALLBACKS["organization_name"]) or name
    industry_value = (industry or "").strip()
    if not industry_value or industry_value.lower() == "general":
        industry_value = _first(_SCALAR_FALLBACKS["industry"]) or industry_value
    selling = (what_selling or "").strip()
    placeholder = "product or service (to be refined from uploaded documents)"
    if not selling or selling.lower().startswith(placeholder):
        selling = _first(_SCALAR_FALLBACKS["what_selling"]) or selling

    if name:
        blocks["company_identity"]["organization_name"] = name

    closing = autofill_text(fields, "company_setup.additional_notes")
    if closing and not str(blocks["company_identity"].get("additional_notes") or "").strip():
        blocks["company_identity"]["additional_notes"] = closing

    return {
        "organization_name": name or organization_name,
        "industry": industry_value or industry,
        "what_selling": selling or what_selling,
        "onboarding_closing_notes": closing,
        **{key: (value or None) for key, value in blocks.items()},
    }


def apply_autofill_to_dna_row(row: Any, fields: Optional[Dict[str, Any]]) -> bool:
    """Fill empty Company Information blocks from a stored AutofillMap."""
    from sqlalchemy.orm.attributes import flag_modified

    if not isinstance(fields, dict) or not fields:
        return False
    insights: Dict[str, Any] = dict(row.ai_insights) if isinstance(row.ai_insights, dict) else {}
    blocks: Dict[str, Any] = dict(insights.get("team_onboarding_blocks") or {})
    changed = False
    for field_key, (block_name, block_key) in _BLOCK_MAP.items():
        text = autofill_text(fields, field_key)
        if not text:
            continue
        block = _block_copy(blocks.get(block_name))
        current = block.get(block_key)
        if current is None or not str(current).strip():
            block[block_key] = text[:8000]
            blocks[block_name] = block
            changed = True
    closing = autofill_text(fields, "company_setup.additional_notes")
    if closing and not str(insights.get("onboarding_closing_notes") or "").strip():
        insights["onboarding_closing_notes"] = closing[:8000]
        changed = True
    if changed:
        insights["team_onboarding_blocks"] = blocks
        row.ai_insights = insights
        try:
            flag_modified(row, "ai_insights")
        except Exception:  # noqa: BLE001
            pass
    return changed


def attach_rag_documents_to_source_files(row: Any, documents: Iterable[Dict[str, Any]]) -> bool:
    """Record ingested onboarding files on Company Information so health counts them."""
    from app.features.company_dna.schemas import _coerce_source_files

    existing = _coerce_source_files(getattr(row, "source_files", None))
    seen = {
        str(item.get("name") or "").strip().lower()
        for item in existing
        if isinstance(item, dict)
    }
    changed = False
    for doc in documents:
        if str(doc.get("source_type") or "") != "document":
            continue
        filename = str(doc.get("filename") or "").strip()
        if not filename or filename.lower() in seen:
            continue
        lower = filename.lower()
        file_type = "pdf" if lower.endswith(".pdf") else "doc"
        existing.append(
            {
                "id": str(doc.get("id") or filename),
                "name": filename[:255],
                "type": file_type,
                "source": "upload",
                "page_count": int(doc.get("num_pages") or 0),
            }
        )
        seen.add(filename.lower())
        changed = True
    if changed:
        row.source_files = existing
    return changed


def organization_uuid(value: Any) -> Optional[UUID]:
    try:
        return value if isinstance(value, UUID) else UUID(str(value))
    except (TypeError, ValueError):
        return None
