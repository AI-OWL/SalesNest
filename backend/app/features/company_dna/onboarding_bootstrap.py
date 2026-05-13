"""Seed CompanyDna from team onboarding payload (single LLM-supported pass)."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.company_dna.admin_brief import apply_admin_brief_if_needed
from app.models.company_dna import CompanyDna

logger = logging.getLogger(__name__)


def _s(v: Any) -> str:
    return (str(v) if v is not None else "").strip()


def _format_block(title: str, data: Optional[Dict[str, Any]]) -> str:
    if not data or not isinstance(data, dict):
        return ""
    lines = [f"## {title}"]
    for k, val in data.items():
        if val is None or val == "":
            continue
        lines.append(f"**{k}:**\n{_s(val)}")
    return "\n".join(lines).strip()


def bootstrap_company_dna_from_team_onboarding(
    db: Session,
    organization_id: UUID,
    *,
    organization_name: str,
    industry: str,
    what_selling: str,
    company_identity: Optional[Dict[str, Any]] = None,
    what_you_sell_block: Optional[Dict[str, Any]] = None,
    icp_block: Optional[Dict[str, Any]] = None,
    great_looks_block: Optional[Dict[str, Any]] = None,
    culture_block: Optional[Dict[str, Any]] = None,
) -> None:
    """Create or update CompanyDna row using structured onboarding answers (grounded text, no CRM crawl)."""
    row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
    if not row:
        row = CompanyDna(
            organization_id=organization_id,
            company_name=(organization_name or "Company")[:255],
            industry=(industry or "")[:255] or None,
            product_description=(what_selling or "")[:50000] if what_selling else None,
            company_description=None,
            icp_profile={},
            value_propositions=[],
            health_scores={},
        )
        db.add(row)
        db.flush()

    row.company_name = (organization_name or row.company_name or "Company")[:255]
    row.industry = (industry or row.industry or "")[:255] or None
    row.product_description = (what_selling or row.product_description or "")[:50000] if what_selling else row.product_description

    icp = dict(row.icp_profile or {}) if isinstance(row.icp_profile, dict) else {}
    if icp_block and isinstance(icp_block, dict):
        desc_parts = [
            _s(icp_block.get("ideal_customer_profile")),
            _s(icp_block.get("primary_buyer_persona")),
            _s(icp_block.get("pain_points")),
        ]
        merged_icp = "\n\n".join(p for p in desc_parts if p)
        if merged_icp:
            icp["description"] = merged_icp[:20000]
        br = _s(icp_block.get("primary_buyer_persona"))
        if br:
            icp["buyer_role"] = br[:500]
    row.icp_profile = icp

    narrative_parts = [
        _format_block("Company identity", company_identity),
        _format_block("What you sell", what_you_sell_block),
        _format_block("Buyers & ICP", icp_block),
        _format_block('What "great" looks like', great_looks_block),
        _format_block("Culture & communication", culture_block),
    ]
    bundle = "\n\n\n".join(p for p in narrative_parts if p).strip()

    wn = _s(great_looks_block.get("top_performer_description")) if isinstance(great_looks_block, dict) else ""
    kult = _s(culture_block.get("communication_style")) if isinstance(culture_block, dict) else ""
    if isinstance(great_looks_block, dict):
        km = _s(great_looks_block.get("key_metrics"))
        wp: list[str] = []
        if wn:
            wp.append(f"Top performers: {wn}")
        if km:
            wp.append(f"Key metrics: {km}")
        if wp:
            row.winning_patterns = "\n".join(wp)[:30000]

    if kult:
        row.sales_methodology = f"Communication style: {kult}"[:10000]

    insights: Dict[str, Any] = dict(row.ai_insights) if isinstance(row.ai_insights, dict) else {}
    insights["team_onboarding_bundle"] = bundle[:120000]
    insights["team_onboarding_blocks"] = {
        "company_identity": company_identity,
        "what_you_sell_block": what_you_sell_block,
        "icp_block": icp_block,
        "great_looks_block": great_looks_block,
        "culture_block": culture_block,
    }
    insights["onboarding_dna_version"] = 1
    row.ai_insights = insights

    if bundle and len(bundle) > 800:
        row.company_description = bundle[:25000]

    vc: list[str] = []
    if isinstance(what_you_sell_block, dict):
        v = _s(what_you_sell_block.get("one_line_pitch"))
        if v:
            vc.append(v[:400])
    if isinstance(culture_block, dict):
        for key in ("core_values", "day_one_pride"):
            v = _s(culture_block.get(key))
            if v:
                vc.append(v[:400])
    if vc:
        row.value_propositions = vc[:12]

    row.dna_built_at = datetime.now(timezone.utc)
    db.flush()
    try:
        apply_admin_brief_if_needed(db, row, allow_llm=True)
    except Exception:
        logger.warning("company_dna.apply_admin_brief_after_onboarding_failed", exc_info=True)
