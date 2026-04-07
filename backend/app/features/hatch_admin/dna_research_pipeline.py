"""
Deep company DNA research: web brief + structured JSON saved to CompanyDna.ai_insights.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.hatch_ai.llm import openai_chat_json, perplexity_company_brief
from app.features.sector.sector_registry import SECTOR_REGISTRY, infer_sector_id_from_industry_text
from app.models.company_dna import CompanyDna

logger = logging.getLogger(__name__)

REPORT_SCHEMA_HINT = """
Return ONLY valid JSON (no markdown) with keys:
{
  "company_overview": "string",
  "value_proposition": "string",
  "icp": "string",
  "tone_and_voice": "string",
  "key_differentiators": ["string"],
  "market_position": "string",
  "key_competitors": [{"name":"string","notes":"string"}],
  "industry_trends": ["string"],
  "market_size_notes": "string",
  "growth_opportunities": ["string"],
  "sales_challenges": ["string"],
  "common_buyer_objections": ["string"],
  "sales_improvement_areas": ["string"],
  "current_pain_points": ["string"],
  "headline_insights": ["string"],
  "suggested_module_topics": ["string"],
  "suggested_scenario_types": ["string"],
  "priority_training_areas": ["string"]
}
Use concise strings; lists max 8 items unless headline_insights (exactly 3 short punchy strings).
"""


async def run_deep_company_research(organization_id: UUID) -> Dict[str, Any]:
    """
    Fetch Company DNA row, run Perplexity brief + OpenAI structuring, merge into ai_insights.
    Returns the merged ai_insights dict.
    """
    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if not dna:
            raise ValueError("Company DNA not found for organization")

        company_name = dna.company_name
        website = (dna.company_website or "").strip() or None
        sector_id = (dna.sector_id or "").strip()
        if not sector_id:
            sector_id = infer_sector_id_from_industry_text(dna.industry) or "other"
        base_key = sector_id.split(":", 1)[0].strip() if sector_id else "other"
        sector_profile = SECTOR_REGISTRY.get(base_key) or SECTOR_REGISTRY["other"]
        sector_label = sector_profile.label

        extra = (dna.company_description or "")[:4000]
        icp = (dna.icp_description or "")[:2000]

    brief = ""
    try:
        brief = await perplexity_company_brief(company_name, website)
    except Exception as e:
        logger.warning("dna_research.perplexity_failed", error=str(e))

    if not brief.strip():
        brief = f"{company_name} — {sector_label}. {extra}"

    user_prompt = f"""Company: {company_name}
Website: {website or 'unknown'}
Sector context: {sector_label}
Known description: {extra}
ICP notes: {icp}

Raw research notes:
{brief[:16000]}

{REPORT_SCHEMA_HINT}
"""

    try:
        parsed = await openai_chat_json(
            "You are a senior sales intelligence analyst. Extract structured company DNA from notes.",
            user_prompt,
            temperature=0.35,
        )
    except Exception as e:
        logger.exception("dna_research.openai_failed")
        raise ValueError(f"LLM synthesis failed: {e}") from e

    if not isinstance(parsed, dict):
        parsed = {}

    generated_at = datetime.now(timezone.utc).isoformat()
    report: Dict[str, Any] = {
        "company_overview": str(parsed.get("company_overview", ""))[:4000],
        "value_proposition": str(parsed.get("value_proposition", ""))[:4000],
        "icp": str(parsed.get("icp", ""))[:4000],
        "tone_and_voice": str(parsed.get("tone_and_voice", ""))[:2000],
        "key_differentiators": _as_str_list(parsed.get("key_differentiators"), 12),
        "market_position": str(parsed.get("market_position", ""))[:500],
        "key_competitors": _as_competitors(parsed.get("key_competitors")),
        "industry_trends": _as_str_list(parsed.get("industry_trends"), 8),
        "market_size_notes": str(parsed.get("market_size_notes", ""))[:2000],
        "growth_opportunities": _as_str_list(parsed.get("growth_opportunities"), 8),
        "sales_challenges": _as_str_list(parsed.get("sales_challenges"), 10),
        "common_buyer_objections": _as_str_list(parsed.get("common_buyer_objections"), 12),
        "sales_improvement_areas": _as_str_list(parsed.get("sales_improvement_areas"), 10),
        "current_pain_points": _as_str_list(parsed.get("current_pain_points"), 10),
        "headline_insights": _as_str_list(parsed.get("headline_insights"), 3),
        "suggested_module_topics": _as_str_list(parsed.get("suggested_module_topics"), 12),
        "suggested_scenario_types": _as_str_list(parsed.get("suggested_scenario_types"), 12),
        "priority_training_areas": _as_str_list(parsed.get("priority_training_areas"), 10),
        "generated_at": generated_at,
        "sector_id": sector_id,
        "sector_label": sector_label,
    }

    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if not dna:
            raise ValueError("Company DNA disappeared during research")
        insights = dict(dna.ai_insights or {})
        insights["company_intelligence_report"] = report
        insights["company_intelligence_generated_at"] = generated_at
        dna.ai_insights = insights
        db.add(dna)
        db.flush()
        return dict(insights)


def _as_str_list(val: Any, max_n: int) -> list[str]:
    if not isinstance(val, list):
        return []
    out: list[str] = []
    for x in val[:max_n]:
        s = str(x).strip()
        if s:
            out.append(s[:800])
    return out


def _as_competitors(val: Any) -> list[Dict[str, str]]:
    if not isinstance(val, list):
        return []
    out: list[Dict[str, str]] = []
    for x in val[:8]:
        if isinstance(x, dict):
            name = str(x.get("name", "")).strip()[:200]
            notes = str(x.get("notes", "")).strip()[:500]
            if name:
                out.append({"name": name, "notes": notes})
    return out
