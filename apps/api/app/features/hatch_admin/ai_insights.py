"""
Hatch AI Insights Generator - Uses OpenAI to generate industry-specific
objections and insights from Company Information data.

Uses the same Chat Completions path as `app.features.hatch_ai.llm.openai_chat_json`
(gpt-4o-mini + json_object). Avoids invalid model ids / reasoning-only params that
return 400 from api.openai.com.
"""

import logging
from typing import Dict, List, Tuple

from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)


class HatchInsightsGenerator:
    """
    Generates industry-specific objections and sales insights from
    Company Information using OpenAI.
    """

    async def generate_insights(self, dna_data: Dict) -> Tuple[List[dict], dict]:
        """
        Generate objections and insights from Company Information.

        Args:
            dna_data: Dict with company_name, industry, company_description,
                      icp_description, prospect_roles, sales_methodology, etc.

        Returns:
            Tuple of (objections_list, insights_dict)
        """
        context = self._build_context(dna_data)

        system_prompt = """You are an expert B2B sales strategist and trainer.
Given a company's DNA and ICP information, generate realistic sales objections
that their reps will encounter, along with industry-specific insights.

Return ONLY valid JSON matching the schema below. Be specific to the industry,
company size, and buyer personas described."""

        user_prompt = f"""Analyze this company's sales context and generate objections and insights:

{context}

Generate a JSON object with this exact structure:
{{
    "objections": [
        {{
            "objection": "The specific objection text a prospect would say",
            "category": "price|timing|competitor|trust|need|authority|inertia",
            "severity": "high|medium|low",
            "typical_role": "Which prospect role typically raises this"
        }}
    ],
    "insights": {{
        "industry_trends": ["Trend relevant to their sales motion (3-5 items)"],
        "common_pain_points": ["Pain points their ICP experiences (3-5 items)"],
        "recommended_talk_tracks": [
            {{
                "scenario": "Brief scenario description",
                "approach": "Recommended approach for this scenario"
            }}
        ],
        "competitive_landscape_notes": "Brief note on what competitors likely offer",
        "buying_cycle_estimate": "Typical buying cycle length for this ICP"
    }}
}}

Generate 8-12 objections covering multiple categories.
Make everything specific to their industry ({dna_data.get('industry', 'technology')})
and ICP ({dna_data.get('icp_description', 'not specified')})."""

        try:
            result = await openai_chat_json(
                system_prompt,
                user_prompt,
                model="gpt-4o-mini",
                temperature=0.7,
            )
            objections = result.get("objections", [])
            insights = result.get("insights", {})
            if not isinstance(objections, list):
                objections = []
            if not isinstance(insights, dict):
                insights = {}
            return objections, insights

        except Exception as e:
            logger.error(f"OpenAI insights generation failed: {e}")
            raise

    def _build_context(self, dna_data: Dict) -> str:
        parts = []
        parts.append(f"COMPANY: {dna_data.get('company_name', 'Unknown')}")
        parts.append(f"INDUSTRY: {dna_data.get('industry', 'Not specified')}")

        if dna_data.get("company_size"):
            parts.append(f"COMPANY SIZE: {dna_data['company_size']} employees")
        if dna_data.get("company_description"):
            parts.append(f"DESCRIPTION: {dna_data['company_description']}")
        if dna_data.get("company_one_pager"):
            parts.append(f"ONE-PAGER: {dna_data['company_one_pager']}")
        if dna_data.get("company_website"):
            parts.append(f"WEBSITE: {dna_data['company_website']}")

        parts.append("\n--- TARGET BUYER ---")
        if dna_data.get("prospect_roles"):
            roles = ", ".join(dna_data["prospect_roles"])
            parts.append(f"PROSPECT ROLES: {roles}")
        if dna_data.get("icp_description"):
            parts.append(f"ICP: {dna_data['icp_description']}")
        if dna_data.get("prospect_company_size_range"):
            parts.append(f"TARGET COMPANY SIZE: {dna_data['prospect_company_size_range']}")
        if dna_data.get("sales_methodology"):
            parts.append(f"SALES METHODOLOGY: {dna_data['sales_methodology']}")

        return "\n".join(parts)
