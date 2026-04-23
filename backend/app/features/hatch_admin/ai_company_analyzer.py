"""
Company Analyzer - Uses OpenAI to infer company profile from minimal inputs.

Follows the same pattern as ai_insights.py:
- Uses httpx.AsyncClient for OpenAI API calls
- Uses gpt-5-mini with JSON response format
- Returns structured data
"""

import json
import logging
from typing import Optional

import httpx

from app.config import settings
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
    "core_value_proposition": "A refined, concise value proposition for {company_name}"
}}

Generate 3-5 prospect roles and 4-6 common objections. Make them specific to this company's market."""

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": settings.ENRICHMENT_MODEL,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        **({"reasoning_effort": "minimal"} if "gpt-5" in settings.ENRICHMENT_MODEL else {}),
                    },
                )
                if response.status_code != 200:
                    error_body = response.text
                    logger.error(f"OpenAI API error {response.status_code}: {error_body}")
                    response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)

                # Ensure expected keys exist with defaults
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
                }

        except Exception as e:
            logger.error(f"OpenAI company analysis failed: {e}")
            raise
