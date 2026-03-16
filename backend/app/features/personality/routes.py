"""
Personality Profiling API Routes

Endpoints for personality profiling operations.
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, get_auth_context

from .dto import PersonalityProfileResponse
from .engine import PersonalityEngine, get_enrichment_worker

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/leads/{lead_id}/personality", response_model=PersonalityProfileResponse)
async def get_personality_profile(
    lead_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Get personality profile for a lead.

    Returns Big Five scores and 16 Personalities classification.
    """
    engine = PersonalityEngine()
    profile = await engine.data.get_profile_by_lead_id(lead_id)

    if not profile:
        raise HTTPException(status_code=404, detail="Personality profile not found")

    return profile


@router.post("/leads/{lead_id}/personality/enrich")
async def trigger_enrichment(
    lead_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Manually trigger personality enrichment for a lead.

    This will process the lead immediately instead of waiting for the background worker.
    """
    engine = PersonalityEngine()

    try:
        success = await engine.enrich_lead(lead_id)
        if success:
            profile = await engine.data.get_profile_by_lead_id(lead_id)
            return {"message": "Enrichment completed", "profile": profile}
        else:
            raise HTTPException(status_code=500, detail="Enrichment failed")
    except Exception as e:
        logger.error(f"Error triggering enrichment for lead {lead_id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Enrichment error: {str(e)}")


@router.post("/personality/process-pending")
async def process_pending_leads(
    limit: int = 10,
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Manually trigger processing of pending lead enrichments.

    Useful for immediate processing or testing.
    This endpoint processes leads that are pending enrichment.
    """
    worker = get_enrichment_worker()

    try:
        processed = await worker.process_pending_leads(limit=limit)
        return {
            "message": f"Processed {processed} leads",
            "processed_count": processed,
        }
    except Exception as e:
        logger.error(f"Error processing pending leads: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Processing error: {str(e)}")
