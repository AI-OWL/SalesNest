"""
Company Analyzer - Uses OpenAI to infer company profile from minimal inputs.

Uses the shared ``openai_chat_json`` helper (``settings.ENRICHMENT_MODEL``, JSON mode,
temperature) — same contract as other Hatch AI paths. Do not pass o-series-only
parameters (e.g. ``reasoning_effort``) unless the configured model supports them.
"""

import logging
from typing import Optional

from app.config import settings
from app.features.hatch_ai.llm import openai_chat_json
from app.features.intelligence.cache import get_cache
from app.features.intelligence.search.scraper import get_scraper

logger = logging.getLogger(__name__)


class CompanyAnalyzer:
    """
    Analyzes company information from minimal inputs (name, website, product
    description, documents) and infers a full company profile using AI.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    async def analyze(
        self,
        company_name: str,
        website_url: Optional[str] = None,
        product_description: Optional[str] = None,
        value_proposition: Optional[str] = None,
        document_text: Optional[str] = None,
    ) -> dict:
        """
        Analyze company information and infer a full profile.

        Returns dict with: industry, company_description, icp_description,
        prospect_roles, prospect_company_size_range, sales_methodology,
        common_objections, core_value_proposition, website_scraped, sources_used
        """
        sources_used = []
        website_scraped = False
        website_content = None

        # 1. Scrape website if URL provided (with cache)
        if website_url:
            # Normalize URL: ensure protocol is present
            normalized_url = website_url.strip()
            if not normalized_url.startswith(("http://", "https://")):
                normalized_url = f"https://{normalized_url}"

            try:
                cache = get_cache()
                scraper = get_scraper()

                async def _fetch_website():
                    return await scraper.fetch_page(normalized_url)

                website_content = await cache.get_or_fetch(
                    query=normalized_url,
                    cache_type="company_website",
                    fetch_fn=_fetch_website,
                    ttl_hours=24,
                )
                if website_content and not website_content.startswith("Error:"):
                    website_scraped = True
                    sources_used.append("website")
                else:
                    website_content = None
            except Exception as e:
                logger.warning(f"Website scrape failed for {website_url}: {e}")
                website_content = None

        # 2. Track other sources
        if product_description:
            sources_used.append("product_description")
        if value_proposition:
            sources_used.append("value_proposition")
        if document_text:
            sources_used.append("uploaded_document")

        # 3. Build combined context
        context = self._build_context(
            company_name=company_name,
            website_content=website_content,
            product_description=product_description,
            value_proposition=value_proposition,
            document_text=document_text,
        )

        # 4. Call AI to infer profile
        result = await self._call_ai(company_name, context)
        result["website_scraped"] = website_scraped
        result["sources_used"] = sources_used

        return result

    def _build_context(
        self,
        company_name: str,
        website_content: Optional[str],
        product_description: Optional[str],
        value_proposition: Optional[str],
        document_text: Optional[str],
    ) -> str:
        parts = [f"COMPANY NAME: {company_name}"]

        if website_content:
            # Truncate to avoid token limits
            truncated = website_content[:8000]
            parts.append(f"\nWEBSITE CONTENT:\n{truncated}")

        if product_description:
            parts.append(f"\nPRODUCT DESCRIPTION:\n{product_description}")

        if value_proposition:
            parts.append(f"\nVALUE PROPOSITION:\n{value_proposition}")

        if document_text:
            truncated = document_text[:8000]
            parts.append(f"\nUPLOADED DOCUMENT:\n{truncated}")

        return "\n".join(parts)

    async def _call_ai(self, company_name: str, context: str) -> dict:
        system_prompt = """You are an expert B2B sales strategist. Given information about a company
(which may include their website content, product description, value proposition,
and/or uploaded documents), infer a complete company sales profile.

Return ONLY valid JSON matching the exact schema below. Be specific and actionable.
If you lack information for a field, make your best inference based on what you have.
For prospect_roles and common_objections, generate realistic entries based on the
company's likely market."""

        user_prompt = f"""Analyze this company and generate their sales profile:

{context}

Return a JSON object with this exact structure:
{{
    "industry": "The company's primary industry (e.g., 'SaaS', 'Healthcare IT', 'FinTech')",
    "company_description": "A 2-3 sentence description of what the company does",
    "icp_description": "A description of their ideal customer profile - who buys this product, what kind of company, what problems they have",
    "prospect_roles": ["Role 1", "Role 2", "Role 3"],
    "prospect_company_size_range": "The likely target company size range (e.g., '51-200', '201-1000', '1001-5000')",
    "sales_methodology": "Primary framework: one of MEDDIC, Challenger Sale, SPIN Selling, Sandler, Solution Selling. If the team clearly blends multiple approaches (common for B2B), use the single word Custom followed by a dash and a short sentence (e.g. 'Custom — SPIN-style discovery plus MEDDIC qualification for enterprise').",
    "common_objections": ["Objection 1", "Objection 2", "Objection 3", "Objection 4", "Objection 5"],
    "core_value_proposition": "A refined, concise value proposition for {company_name}",
    "analyst_snapshot": "2-4 sentences: how the company positions in market, what they optimize for, and how a senior analyst would describe their motion.",
    "competitive_context": "2-4 sentences: likely competitors or alternatives, differentiation, and win/loss themes inferred from context.",
    "market_signals": "2-4 sentences: products, recent themes, categories they play in, and where public signals point (stay grounded in provided text).",
    "org_culture_ethics": "1-3 sentences: inferred values, trust/safety themes, or employer brand signals only if supported by context; otherwise say what is unknown.",
    "gaps_and_risks": "2-4 sentences: execution gaps, lagging areas, or buyer objections the sales org should expect — realistic, not alarmist."
}}

Generate 3-5 prospect roles and 4-6 common objections. Make them specific to this company's market.
Keep analyst_snapshot, competitive_context, market_signals, org_culture_ethics, and gaps_and_risks concise and readable on a SaaS onboarding screen (no bullet dumps inside strings)."""

        try:
            result = await openai_chat_json(
                system_prompt,
                user_prompt,
                model=settings.ENRICHMENT_MODEL,
                temperature=0.35,
                timeout=60.0,
            )
        except Exception as e:
            logger.error(f"OpenAI company analysis failed: {e}")
            raise

        return {
            "industry": result.get("industry", "Technology"),
            "company_description": result.get("company_description", ""),
            "icp_description": result.get("icp_description", ""),
            "prospect_roles": result.get("prospect_roles", []),
            "prospect_company_size_range": result.get(
                "prospect_company_size_range", "51-200"
            ),
            "sales_methodology": result.get("sales_methodology", "Solution Selling"),
            "common_objections": result.get("common_objections", []),
            "core_value_proposition": result.get("core_value_proposition", ""),
            "analyst_snapshot": (result.get("analyst_snapshot") or "")[:2000],
            "competitive_context": (result.get("competitive_context") or "")[:2000],
            "market_signals": (result.get("market_signals") or "")[:2000],
            "org_culture_ethics": (result.get("org_culture_ethics") or "")[:1200],
            "gaps_and_risks": (result.get("gaps_and_risks") or "")[:2000],
        }
