"""
Shared Company Context Builder - Builds a comprehensive context string
from CompanyDna + HatchConfig for use by all AI course generation modules.
"""

import json
from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.crm_intelligence import format_crm_intelligence_block
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig


def _insights_without_crm_blob(ai_insights: dict) -> dict:
    """Non-CRM insights for prompts — CRM is expanded in a dedicated block."""
    copy = dict(ai_insights)
    copy.pop("crm_enrichment", None)
    return copy


def build_company_context(organization_id: UUID) -> str:
    """Build a comprehensive context string from all available company data.

    Queries CompanyDna and HatchConfig to produce a single text block
    that AI modules can use as their company context.

    CRM objections, buyer language, lost stages, and competitors are emitted
    in full via format_crm_intelligence_block (not truncated JSON).
    """
    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        config = (
            db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        )

        parts = []

        if dna:
            parts.append(f"COMPANY: {dna.company_name}")
            if dna.industry:
                parts.append(f"INDUSTRY: {dna.industry}")
            if dna.company_size:
                parts.append(f"COMPANY SIZE: {dna.company_size}")
            if dna.company_description:
                parts.append(f"DESCRIPTION: {dna.company_description}")
            if dna.company_one_pager:
                one_pager = dna.company_one_pager
                if len(one_pager) > 8_000:
                    one_pager = one_pager[:8_000] + "\n[...truncated for performance...]"
                parts.append(f"COMPANY ONE-PAGER:\n{one_pager}")
            if dna.company_website:
                parts.append(f"WEBSITE: {dna.company_website}")
            if dna.icp_description:
                parts.append(f"ICP: {dna.icp_description}")
            if dna.prospect_roles:
                parts.append(f"PROSPECT ROLES: {', '.join(dna.prospect_roles)}")
            if dna.prospect_company_size_range:
                parts.append(f"PROSPECT COMPANY SIZE: {dna.prospect_company_size_range}")
            if dna.sales_methodology:
                parts.append(f"SALES METHODOLOGY: {dna.sales_methodology}")

            if dna.ai_generated_objections:
                parts.append(f"OBJECTIONS: {json.dumps(dna.ai_generated_objections, indent=2)}")

            crm_block = format_crm_intelligence_block(dna, config)
            if crm_block:
                parts.append(crm_block)

            if dna.winning_patterns and dna.winning_patterns.strip():
                wp = dna.winning_patterns.strip()
                if len(wp) > 2_000:
                    wp = wp[:2_000] + "\n[...truncated...]"
                parts.append(f"WINNING PATTERNS / BUYER LANGUAGE:\n{wp}")

            if isinstance(dna.objections_profile, list) and dna.objections_profile:
                obj_lines = []
                for item in dna.objections_profile[:25]:
                    if isinstance(item, dict) and item.get("text"):
                        obj_lines.append(f"  - {item['text']}")
                if obj_lines:
                    parts.append("STRUCTURED OBJECTIONS PROFILE:\n" + "\n".join(obj_lines))

            if isinstance(dna.competitors_profile, list) and dna.competitors_profile:
                comp_lines = []
                for item in dna.competitors_profile[:15]:
                    if isinstance(item, dict) and item.get("name"):
                        comp_lines.append(f"  - {item['name']}: {item.get('positioning', '')}")
                if comp_lines:
                    parts.append("COMPETITORS PROFILE:\n" + "\n".join(comp_lines))

            if dna.ai_insights and isinstance(dna.ai_insights, dict):
                other = _insights_without_crm_blob(dna.ai_insights)
                if other:
                    insights_str = json.dumps(other, indent=2)
                    if len(insights_str) > 5_000:
                        insights_str = insights_str[:5_000] + "\n[...truncated...]"
                    parts.append(f"AI INSIGHTS (reviews, web, social):\n{insights_str}")

        if config:
            if config.product_description:
                parts.append(f"PRODUCT: {config.product_description}")
            if config.core_value_proposition:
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
