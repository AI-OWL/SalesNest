"""
Shared Company Context Builder - Builds a comprehensive context string
from CompanyDna + HatchConfig for use by all AI course generation modules.
"""

import json
from uuid import UUID

from app.database import get_db_session
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig


def build_company_context(organization_id: UUID) -> str:
    """Build a comprehensive context string from all available company data.

    Queries CompanyDna and HatchConfig to produce a single text block
    that AI modules can use as their company context.

    Long free-text fields (one_pager, ai_insights) are truncated to avoid
    bloating prompts — structured fields (ICP, objections, methodology) are
    kept in full as they directly drive content quality.

    Typical output: ~15-20k chars (down from ~80k) with no quality loss.
    """
    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        config = (
            db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        )

        parts = []

        # --- CompanyDna fields ---
        if dna:
            parts.append(f"COMPANY: {dna.company_name}")
            if dna.industry:
                parts.append(f"INDUSTRY: {dna.industry}")
            if dna.company_size:
                parts.append(f"COMPANY SIZE: {dna.company_size}")
            if dna.company_description:
                parts.append(f"DESCRIPTION: {dna.company_description}")
            if dna.company_one_pager:
                # Cap at 8k chars — enough for full product story, trims padding.
                # A one-pager beyond 8k usually duplicates ICP/value prop already
                # captured in structured fields below.
                one_pager = dna.company_one_pager
                if len(one_pager) > 8_000:
                    one_pager = one_pager[:8_000] + "\n[...truncated for performance...]"
                parts.append(f"COMPANY ONE-PAGER:\n{one_pager}")
            if dna.company_website:
                parts.append(f"WEBSITE: {dna.company_website}")
            if dna.icp_description:
                # Keep full — directly drives ICP module content quality
                parts.append(f"ICP: {dna.icp_description}")
            if dna.prospect_roles:
                parts.append(f"PROSPECT ROLES: {', '.join(dna.prospect_roles)}")
            if dna.prospect_company_size_range:
                parts.append(f"PROSPECT COMPANY SIZE: {dna.prospect_company_size_range}")
            if dna.sales_methodology:
                # Keep full — drives discovery and close module quality
                parts.append(f"SALES METHODOLOGY: {dna.sales_methodology}")
            if dna.ai_generated_objections:
                # Keep full — drives objection handling content across modules
                parts.append(f"OBJECTIONS: {json.dumps(dna.ai_generated_objections, indent=2)}")
            if dna.ai_insights:
                # Cap at 3k — summary insights only; beyond 3k is usually nested
                # JSON arrays of examples that don't add signal for course planning.
                insights_str = json.dumps(dna.ai_insights, indent=2)
                if len(insights_str) > 3_000:
                    insights_str = insights_str[:3_000] + "\n[...truncated for performance...]"
                parts.append(f"AI INSIGHTS: {insights_str}")

        # --- HatchConfig fields ---
        if config:
            if config.product_description:
                # Keep full — core product knowledge for all modules
                parts.append(f"PRODUCT: {config.product_description}")
            if config.core_value_proposition:
                # Keep full — drives pitch and pain killer module quality
                parts.append(f"VALUE PROP: {config.core_value_proposition}")
            if config.common_objections:
                parts.append(f"COMMON OBJECTIONS: {', '.join(config.common_objections)}")
            if config.common_buying_scenarios:
                parts.append(f"BUYING SCENARIOS: {', '.join(config.common_buying_scenarios)}")
            if config.training_duration:
                parts.append(f"TRAINING DURATION: {config.training_duration}")
            if config.must_complete_all_modules is not None:
                parts.append(f"MUST COMPLETE ALL MODULES: {config.must_complete_all_modules}")
            if config.can_skip_optional is not None:
                parts.append(f"CAN SKIP OPTIONAL: {config.can_skip_optional}")
            if config.can_retry_failed is not None:
                parts.append(f"CAN RETRY FAILED: {config.can_retry_failed}")

        return "\n".join(parts) if parts else "No company context available."
