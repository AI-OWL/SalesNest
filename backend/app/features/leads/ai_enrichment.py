"""Post-ingest pipeline: enrichment → optional location intel → AI persona → lead_metadata."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.config import settings
from app.features.hatch_ai.llm import openai_chat_json
from app.features.leads.ai.persona_engine import AIPersonaEngine
from app.features.leads.enrichment.enrichment_orchestrator import EnrichmentOrchestrator
from app.models.leads import Lead

logger = logging.getLogger(__name__)


def _score_to_priority(score: int) -> str:
    if score >= 75:
        return "hot"
    if score >= 45:
        return "warm"
    return "cold"


async def _location_intelligence_dict(
    city: str, state: str, zip_code: str
) -> Optional[dict[str, Any]]:
    if not settings.OPENAI_API_KEY:
        return None
    if not (city or state or zip_code):
        return None
    try:
        return await openai_chat_json(
            system=(
                "You summarize U.S. automotive retail context for a dealer rep. "
                "Return JSON only with keys: top_vehicle_segments (array of 3-5 short strings), "
                "price_sensitivity (one word: low|moderate|high), cultural_notes (one short sentence). "
                "No PII."
            ),
            user=f"Market context for automotive shoppers near {city}, {state} {zip_code}.",
            model="gpt-4o-mini",
            temperature=0.2,
        )
    except Exception as e:
        logger.warning("Location intelligence LLM failed: %s", type(e).__name__)
        return None


def _append_timeline(meta: dict[str, Any], message: str) -> None:
    tl = meta.get("intelligence_timeline")
    if not isinstance(tl, list):
        tl = []
    tl.append({"at": datetime.utcnow().isoformat() + "Z", "message": message})
    meta["intelligence_timeline"] = tl[-80:]


def _enriched_profile_blob(enriched: Any) -> dict[str, Any]:
    return {
        "job_title": enriched.job_title,
        "employer": enriched.employer,
        "age_range": enriched.age_range,
        "estimated_income_range": enriched.estimated_income_range,
        "zip_median_income": enriched.zip_median_household_income,
        "family_size": enriched.family_size_estimate,
        "lifestyle_signals": list(enriched.lifestyle_signals or []),
        "enrichment_confidence": enriched.enrichment_confidence,
        "sources": list(enriched.enrichment_sources or []),
    }


def _buyer_persona_blob(persona: Any) -> dict[str, Any]:
    return {
        "name": persona.persona_name,
        "emoji": persona.persona_emoji,
        "summary": persona.one_line_summary,
        "estimated_income": persona.estimated_annual_income,
        "credit_tier": persona.estimated_credit_tier,
        "credit_score_range": persona.estimated_credit_score_range,
        "max_payment": persona.max_monthly_payment,
        "max_vehicle_price": persona.max_vehicle_price,
        "down_payment_rec": persona.recommended_down_payment,
        "finance_term_rec": persona.finance_term_recommendation,
        "top_vehicle_match": persona.top_vehicle_match,
        "alternatives": list(persona.alternative_vehicles or []),
        "trim_rec": persona.trim_recommendation,
        "why_vehicle": persona.why_this_vehicle,
        "personality_type": persona.personality_type,
        "communication_pref": persona.communication_preference,
        "decision_style": persona.decision_making_style,
        "likely_objections": list(persona.likely_objections or []),
        "opening_line": persona.opening_line,
        "key_question": persona.key_question_to_ask,
        "rapport_topic": persona.rapport_topic,
        "avoid": persona.things_to_avoid,
        "deal_maker": persona.deal_maker,
        "deal_breaker": persona.deal_breaker,
        "competing_brands": list(persona.competing_brands or []),
        "competitor_risk": persona.risk_of_competitor_loss,
        "days_to_close_est": persona.estimated_days_to_close,
        "local_context": persona.local_market_context,
        "seasonal_opportunity": persona.seasonal_opportunity,
        "urgency_level": persona.urgency_level,
        "buying_probability_score": persona.buying_probability_score,
    }


async def run_full_intelligence_pipeline(lead_id: UUID, db: Session) -> None:
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        return

    if (lead.lead_metadata or {}).get("buyer_persona"):
        return

    lead.enrichment_status = "in_progress"
    db.commit()
    db.refresh(lead)

    try:
        snap = (lead.lead_metadata or {}).get("automotive")
        snap = snap if isinstance(snap, dict) else {}
        zip_code = str(snap.get("zip_code") or "").strip()
        city = str(snap.get("city") or "").strip()
        state = str(snap.get("state") or "").strip()

        orchestrator = EnrichmentOrchestrator()
        enriched = await orchestrator.enrich(
            email=lead.email or "",
            phone=lead.phone or "",
            first_name=lead.first_name or "",
            last_name=lead.last_name or "",
            zip_code=zip_code,
            city=city,
            state=state,
        )

        if not city and enriched.city:
            city = enriched.city
        if not state and enriched.state:
            state = enriched.state
        if not zip_code and enriched.zip_code:
            zip_code = enriched.zip_code

        location_intel = None
        if zip_code or city or state:
            location_intel = await _location_intelligence_dict(city, state, zip_code)

        engine = AIPersonaEngine()
        persona = await engine.generate_persona(lead, enriched, location_intel)

        priority = _score_to_priority(persona.buying_probability_score)
        meta = dict(lead.lead_metadata or {})
        meta["enriched_profile"] = _enriched_profile_blob(enriched)
        meta["buyer_persona"] = _buyer_persona_blob(persona)
        meta["ai_score"] = float(persona.buying_probability_score)
        meta["ai_urgency"] = persona.urgency_level
        meta["ai_summary"] = persona.one_line_summary
        meta["priority"] = priority

        _append_timeline(
            meta,
            f"AI enrichment complete — score {persona.buying_probability_score}",
        )

        lead.lead_metadata = meta
        lead.enrichment_status = "completed"
        db.commit()
        db.refresh(lead)
    except Exception as e:
        logger.error("Intelligence pipeline failed for lead %s: %s", lead_id, type(e).__name__)
        try:
            lead = db.query(Lead).filter(Lead.id == lead_id).first()
            if lead:
                lead.enrichment_status = "failed"
                m = dict(lead.lead_metadata or {})
                m["intelligence_error"] = "pipeline_failed"
                lead.lead_metadata = m
                db.commit()
        except Exception:
            logger.exception("Failed to mark lead %s as failed", lead_id)
