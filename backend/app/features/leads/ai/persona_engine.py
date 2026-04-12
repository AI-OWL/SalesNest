"""GPT-4o buyer persona generation from Lead + enrichment profile."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Optional

from app.config import settings
from app.features.hatch_ai.llm import openai_chat_json

if TYPE_CHECKING:
    from app.features.leads.enrichment.enrichment_orchestrator import EnrichedPersonProfile
    from app.models.leads import Lead


def _automotive_snapshot(lead: Lead) -> dict[str, Any]:
    md = lead.lead_metadata or {}
    auto = md.get("automotive") if isinstance(md.get("automotive"), dict) else {}
    return {
        "city": (auto.get("city") or "").strip(),
        "state": (auto.get("state") or "").strip(),
        "zip_code": (auto.get("zip_code") or "").strip(),
        "vehicle_year": (auto.get("vehicle_year") or "").strip(),
        "vehicle_make": (auto.get("vehicle_make") or "").strip(),
        "vehicle_model": (auto.get("vehicle_model") or "").strip(),
        "vehicle_trim": (auto.get("vehicle_trim") or "").strip(),
        "vehicle_interest": (auto.get("vehicle_interest") or "").strip(),
        "vehicle_status": (auto.get("vehicle_status") or "").strip(),
        "finance_method": (auto.get("finance_method") or "").strip(),
        "finance_monthly_budget": auto.get("finance_monthly_budget"),
        "timeframe": (auto.get("timeframe") or "").strip(),
        "has_trade_in": auto.get("has_trade_in"),
        "trade_in_year": (auto.get("trade_in_year") or "").strip(),
        "trade_in_make": (auto.get("trade_in_make") or "").strip(),
        "trade_in_model": (auto.get("trade_in_model") or "").strip(),
        "customer_comments": (auto.get("customer_comments") or "").strip(),
        "source_detail": (md.get("source_detail") or "").strip(),
    }


@dataclass
class BuyerPersona:
    persona_name: str
    persona_emoji: str
    one_line_summary: str
    estimated_annual_income: str
    estimated_credit_tier: str
    estimated_credit_score_range: str
    max_monthly_payment: float
    recommended_down_payment: str
    max_vehicle_price: float
    finance_term_recommendation: str
    top_vehicle_match: str
    alternative_vehicles: list[str]
    trim_recommendation: str
    why_this_vehicle: str
    urgency_level: str
    buying_probability_score: int
    estimated_days_to_close: int
    competing_brands: list[str]
    risk_of_competitor_loss: str
    personality_type: str
    communication_preference: str
    decision_making_style: str
    likely_objections: list[str]
    opening_line: str
    key_question_to_ask: str
    rapport_topic: str
    things_to_avoid: str
    deal_maker: str
    deal_breaker: str
    local_market_context: str
    seasonal_opportunity: str
    service_lane_opportunity: str


class AIPersonaEngine:
    """Generates buyer intelligence JSON via GPT-4o."""

    async def generate_persona(
        self,
        lead: Lead,
        enriched: EnrichedPersonProfile,
        location_intel: Optional[dict[str, Any]] = None,
    ) -> BuyerPersona:
        prompt = self._build_prompt(lead, enriched, location_intel)
        data = await self._call_llm(prompt)
        return self._parse_result(data)

    def _build_prompt(
        self,
        lead: Lead,
        enriched: EnrichedPersonProfile,
        location_intel: Optional[dict[str, Any]],
    ) -> str:
        snap = _automotive_snapshot(lead)
        income = enriched.zip_median_household_income or 50000
        if enriched.estimated_income_range:
            nums = re.findall(r"\d+", enriched.estimated_income_range.replace(",", ""))
            if nums:
                income = int(nums[0]) * 1000

        max_payment = (income / 12) * 0.15
        max_price = max_payment * 59

        city = snap["city"] or enriched.city or ""
        state = snap["state"] or enriched.state or ""
        zc = snap["zip_code"] or enriched.zip_code or ""

        loc_block = ""
        if location_intel:
            loc_block = f"""
LOCATION MARKET CONTEXT:
Top vehicle segments in area: {location_intel.get("top_vehicle_segments", [])}
Local price sensitivity: {location_intel.get("price_sensitivity", "unknown")}
Area cultural notes: {location_intel.get("cultural_notes", "unknown")}
"""

        budget = snap["finance_monthly_budget"]
        budget_s = f"${int(float(budget))}" if budget not in (None, "", 0) else "not stated"

        return f"""
You are Marcus, a 30-year automotive sales intelligence expert who has analyzed thousands of car buyers.
Analyze this lead and generate a complete buyer intelligence profile.

LEAD DATA:
Name: {lead.first_name or ""} {lead.last_name or ""}
Location: {city}, {state} {zc}
Vehicle Interest: {snap["vehicle_year"]} {snap["vehicle_make"]} {snap["vehicle_model"]} {snap["vehicle_trim"]}
Interest Type: {snap["vehicle_interest"] or "buy"} ({snap["vehicle_status"] or "new"})
Finance Method: {snap["finance_method"] or "not specified"}
Stated Monthly Budget: {budget_s}
Timeframe: {snap["timeframe"] or "not stated"}
Has Trade-In: {snap["has_trade_in"]} ({snap["trade_in_year"]} {snap["trade_in_make"]} {snap["trade_in_model"]})
Customer Comments: "{snap["customer_comments"] or "none"}"
Lead Source: {snap["source_detail"] or lead.source}

PERSON ENRICHMENT DATA:
Job Title: {enriched.job_title or "unknown"}
Employer: {enriched.employer or "unknown"}
Industry: {enriched.industry or "unknown"}
Seniority: {enriched.seniority or "unknown"}
Estimated Income Range: {enriched.estimated_income_range or "unknown"}
Age Range: {enriched.age_range or "unknown"}
Family Size Estimate: {enriched.family_size_estimate or "unknown"}
Lifestyle Signals: {", ".join(enriched.lifestyle_signals or []) or "none detected"}
Home Ownership: {enriched.home_ownership or "unknown"}

LOCAL MARKET DATA (ZIP {zc}):
Zip Median Household Income: ${enriched.zip_median_household_income:,}
Zip Median Age: {enriched.zip_median_age}
Zip Homeownership Rate: {enriched.zip_homeownership_rate:.0%}
County: {enriched.county}
Metro: {enriched.metro_area or "unknown"}

FINANCIAL MODELING (your calculations):
Estimated Personal Income: ${income:,}/year (from enrichment + zip median)
Maximum Realistic Monthly Payment: ${max_payment:.0f}/month
Maximum Vehicle Price (72mo @ 7% APR): ${max_price:,.0f}
{loc_block}
GENERATE A COMPLETE BUYER INTELLIGENCE PROFILE.
Return ONLY valid JSON with this EXACT structure (all keys required, use 0-100 for buying_probability_score):
{{
  "persona_name": "short memorable name like 'The Practical Family Upgrader'",
  "persona_emoji": "single emoji",
  "one_line_summary": "one sentence describing this buyer",
  "estimated_annual_income": "$X,000–$Y,000",
  "estimated_credit_tier": "super-prime|prime|near-prime|subprime",
  "estimated_credit_score_range": "XXX-XXX",
  "max_monthly_payment": 0,
  "recommended_down_payment": "bring $X,000–$X,000",
  "max_vehicle_price": 0,
  "finance_term_recommendation": "specific advice on term and rate",
  "top_vehicle_match": "Year Make Model Trim",
  "alternative_vehicles": ["option1", "option2"],
  "trim_recommendation": "specific trim name and why",
  "why_this_vehicle": "specific reason tied to their life situation",
  "urgency_level": "buy_now|active_shopping|early_research|cold",
  "buying_probability_score": 0,
  "estimated_days_to_close": 0,
  "competing_brands": ["brand1", "brand2"],
  "risk_of_competitor_loss": "high|medium|low",
  "personality_type": "Analytical|Driver|Expressive|Amiable",
  "communication_preference": "direct_facts|emotional_story|social_proof|deal_focused",
  "decision_making_style": "data_driven|gut_feeling|committee|impulse",
  "likely_objections": ["objection1", "objection2", "objection3"],
  "opening_line": "exact personalized first sentence to say on the call",
  "key_question_to_ask": "the single most important question",
  "rapport_topic": "what to connect on personally before pitching",
  "things_to_avoid": "what not to say or do with this specific buyer",
  "deal_maker": "the one thing most likely to close this deal",
  "deal_breaker": "the one thing that will lose this deal",
  "local_market_context": "1-2 sentences about relevant market conditions in their area",
  "seasonal_opportunity": "any timing-based angle or empty string",
  "service_lane_opportunity": "trade-in or service upsell angle if applicable"
}}
""".strip()

    async def _call_llm(self, prompt: str) -> dict[str, Any]:
        if not settings.OPENAI_API_KEY:
            raise ValueError("OPENAI_API_KEY not configured")
        return await openai_chat_json(
            system=(
                "You are Marcus, an expert automotive buyer analyst. "
                "Respond with a single JSON object only; no markdown."
            ),
            user=prompt,
            model="gpt-4o",
            temperature=0.4,
        )

    def _parse_result(self, data: dict[str, Any]) -> BuyerPersona:
        score = data.get("buying_probability_score", 0)
        try:
            score_i = max(0, min(100, int(float(score))))
        except (TypeError, ValueError):
            score_i = 0
        days = data.get("estimated_days_to_close", 30)
        try:
            days_i = max(0, int(float(days)))
        except (TypeError, ValueError):
            days_i = 30

        def _f(key: str, default: float = 0.0) -> float:
            v = data.get(key, default)
            try:
                return float(v)
            except (TypeError, ValueError):
                return default

        return BuyerPersona(
            persona_name=str(data.get("persona_name") or "Unknown Buyer"),
            persona_emoji=str(data.get("persona_emoji") or "🚗"),
            one_line_summary=str(data.get("one_line_summary") or ""),
            estimated_annual_income=str(data.get("estimated_annual_income") or "Unknown"),
            estimated_credit_tier=str(data.get("estimated_credit_tier") or "prime"),
            estimated_credit_score_range=str(data.get("estimated_credit_score_range") or "Unknown"),
            max_monthly_payment=_f("max_monthly_payment"),
            recommended_down_payment=str(data.get("recommended_down_payment") or ""),
            max_vehicle_price=_f("max_vehicle_price"),
            finance_term_recommendation=str(data.get("finance_term_recommendation") or ""),
            top_vehicle_match=str(data.get("top_vehicle_match") or ""),
            alternative_vehicles=list(data.get("alternative_vehicles") or []),
            trim_recommendation=str(data.get("trim_recommendation") or ""),
            why_this_vehicle=str(data.get("why_this_vehicle") or ""),
            urgency_level=str(data.get("urgency_level") or "early_research"),
            buying_probability_score=score_i,
            estimated_days_to_close=days_i,
            competing_brands=list(data.get("competing_brands") or []),
            risk_of_competitor_loss=str(data.get("risk_of_competitor_loss") or "medium"),
            personality_type=str(data.get("personality_type") or "Amiable"),
            communication_preference=str(data.get("communication_preference") or "social_proof"),
            decision_making_style=str(data.get("decision_making_style") or "gut_feeling"),
            likely_objections=list(data.get("likely_objections") or []),
            opening_line=str(data.get("opening_line") or ""),
            key_question_to_ask=str(data.get("key_question_to_ask") or ""),
            rapport_topic=str(data.get("rapport_topic") or ""),
            things_to_avoid=str(data.get("things_to_avoid") or ""),
            deal_maker=str(data.get("deal_maker") or ""),
            deal_breaker=str(data.get("deal_breaker") or ""),
            local_market_context=str(data.get("local_market_context") or ""),
            seasonal_opportunity=str(data.get("seasonal_opportunity") or ""),
            service_lane_opportunity=str(data.get("service_lane_opportunity") or ""),
        )
