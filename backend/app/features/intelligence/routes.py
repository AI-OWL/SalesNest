"""
Intelligence API Routes

Endpoints for lead management, research, and scouting reports.
"""

import json
import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.features.auth.routes import get_current_user

from .dto import (
    BatchLeadResponse,
    LeadCreate,
    LeadListResponse,
    LeadResponse,
    LeadUpdate,
    ResearchRequest,
    ResearchStatusResponse,
    ScoutingReportResponse,
    SocialResearchRequest,
)
from .engine import IntelligenceEngine

logger = logging.getLogger(__name__)
router = APIRouter()

# Long-lived SSE: help nginx/ALB/Cloudflare over HTTP/2 avoid buffering until first byte
# (which can trigger ERR_HTTP2_PROTOCOL_ERROR if the server is quiet during DB/research startup).
_RESEARCH_SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "Access-Control-Allow-Origin": "*",
    "X-Accel-Buffering": "no",
}


def get_user_id(user) -> str:
    """Extract user ID from user object (handles both MockUser and dict)."""
    if hasattr(user, "id"):
        return str(user.id)
    return str(user.get("id"))


# ============================================================================
# LEAD ENDPOINTS
# ============================================================================


@router.post("/leads", response_model=LeadResponse)
async def create_lead(lead: LeadCreate, user=Depends(get_current_user)):
    """Create a new lead"""
    engine = IntelligenceEngine()
    return await engine.create_lead(get_user_id(user), lead)


@router.get("/leads", response_model=LeadListResponse)
async def list_leads(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    status: Optional[str] = Query(None, description="Filter by enrichment status"),
    user=Depends(get_current_user),
):
    """List leads for the current user"""
    from app.features.auth.routes import ensure_default_lead_exists

    # Ensure user has at least the default John Doe lead
    ensure_default_lead_exists(get_user_id(user))

    engine = IntelligenceEngine()
    result = await engine.list_leads(get_user_id(user), page, per_page, status)
    return LeadListResponse(**result)


@router.get("/leads/batch", response_model=BatchLeadResponse)
async def get_leads_batch(
    ids: str = Query(..., description="Comma-separated lead UUIDs (max 50)"),
    user=Depends(get_current_user),
):
    """Get multiple leads by ID in a single request"""
    from .data import IntelligenceData

    # Parse and validate UUIDs
    raw_ids = [s.strip() for s in ids.split(",") if s.strip()]
    if len(raw_ids) > 50:
        raise HTTPException(status_code=400, detail="Maximum 50 IDs per request")

    lead_ids = []
    for raw_id in raw_ids:
        try:
            lead_ids.append(UUID(raw_id))
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid UUID: {raw_id}")

    data = IntelligenceData()
    return await data.get_leads_batch(lead_ids, UUID(get_user_id(user)))


@router.get("/leads/{lead_id}", response_model=LeadResponse)
async def get_lead(lead_id: UUID, user=Depends(get_current_user)):
    """Get a specific lead"""
    print(f"🔍 [ROUTE] Getting lead: {lead_id}")
    print(f"🔍 [ROUTE] User: {get_user_id(user)}")
    engine = IntelligenceEngine()
    print(f"🔍 [ROUTE] Engine created")
    lead = await engine.get_lead(lead_id)
    print(f"🔍 [ROUTE] Engine returned: {lead}")

    if not lead:
        print(f" [ROUTE] Lead is None, returning 404")
        raise HTTPException(status_code=404, detail="Lead not found")
    print(f"🔍 [ROUTE] Checking ownership: {lead.user_id} vs {get_user_id(user)}")

    # Check ownership
    if str(lead.user_id) != get_user_id(user):
        raise HTTPException(status_code=403, detail="Not authorized")

    return lead


@router.patch("/leads/{lead_id}", response_model=LeadResponse)
async def update_lead(lead_id: UUID, updates: LeadUpdate, user=Depends(get_current_user)):
    """Update a lead"""
    engine = IntelligenceEngine()

    # Check existence and ownership
    existing = await engine.get_lead(lead_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Lead not found")
    if str(existing.user_id) != str(get_user_id(user)):
        raise HTTPException(status_code=403, detail="Not authorized")

    updated = await engine.update_lead(lead_id, updates)
    if not updated:
        raise HTTPException(status_code=500, detail="Failed to update lead")

    return updated


@router.delete("/leads/{lead_id}")
async def delete_lead(lead_id: UUID, user=Depends(get_current_user)):
    """Delete a lead and its scouting report"""
    engine = IntelligenceEngine()

    # Check existence and ownership
    existing = await engine.get_lead(lead_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Lead not found")
    if str(existing.user_id) != str(get_user_id(user)):
        raise HTTPException(status_code=403, detail="Not authorized")

    success = await engine.delete_lead(lead_id)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to delete lead")

    return {"message": "Lead deleted successfully"}


# ============================================================================
# RESEARCH ENDPOINTS
# ============================================================================


@router.post("/leads/{lead_id}/research")
async def start_research(
    lead_id: UUID,
    request: ResearchRequest = ResearchRequest(),
    user=Depends(get_current_user),
):
    """
    Start research on a lead.

    Returns a streaming response with research progress events.
    """
    engine = IntelligenceEngine()

    # Check existence and ownership
    existing = await engine.get_lead(lead_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Lead not found")
    if str(existing.user_id) != str(get_user_id(user)):
        raise HTTPException(status_code=403, detail="Not authorized")

    async def event_generator():
        """Generate SSE events"""
        print(f"[SSE] event_generator started for lead {lead_id}")
        # SSE comment: flushes stream immediately so intermediaries see an active body.
        yield ": stream-open\n\n"
        try:
            async for event in engine.start_research(lead_id, request):
                # Format as SSE
                data = json.dumps(event.model_dump(), default=str)
                print(f"[SSE] Sending event: {event.event_type} - {event.message}")
                yield f"data: {data}\n\n"
        except Exception as e:
            print(f"[SSE] Error: {e}")
            logger.error(f"Research streaming error: {e}")
            error_data = json.dumps({"type": "error", "message": str(e)})
            yield f"data: {error_data}\n\n"
        print(f"[SSE] event_generator finished for lead {lead_id}")

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream; charset=utf-8",
        headers=dict(_RESEARCH_SSE_HEADERS),
    )


@router.post("/leads/{lead_id}/social-research")
async def start_social_research(
    lead_id: UUID,
    body: SocialResearchRequest = SocialResearchRequest(),
    user=Depends(get_current_user),
):
    """
    Social aggregation + emotion/Gender/OCEAN fusion, then deep research with social_emotion_context.
    SSE shape matches standard research streaming.
    """
    engine = IntelligenceEngine()
    existing = await engine.get_lead(lead_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Lead not found")
    if str(existing.user_id) != str(get_user_id(user)):
        raise HTTPException(status_code=403, detail="Not authorized")

    async def event_generator():
        yield ": stream-open\n\n"
        try:
            async for event in engine.start_social_research(lead_id, body):
                data = json.dumps(event.model_dump(), default=str)
                yield f"data: {data}\n\n"
        except Exception as e:
            logger.error(f"Social research streaming error: {e}")
            err = json.dumps({"type": "error", "message": str(e)})
            yield f"data: {err}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream; charset=utf-8",
        headers=dict(_RESEARCH_SSE_HEADERS),
    )


@router.get("/leads/{lead_id}/research/status", response_model=ResearchStatusResponse)
async def get_research_status(lead_id: UUID, user=Depends(get_current_user)):
    """Get the status of research on a lead"""
    engine = IntelligenceEngine()

    # Check existence and ownership
    existing = await engine.get_lead(lead_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Lead not found")
    if str(existing.user_id) != str(get_user_id(user)):
        raise HTTPException(status_code=403, detail="Not authorized")

    return await engine.get_research_status(lead_id)


# ============================================================================
# SCOUTING REPORT ENDPOINTS
# ============================================================================


@router.get("/leads/{lead_id}/report", response_model=ScoutingReportResponse)
async def get_scouting_report(lead_id: UUID, user=Depends(get_current_user)):
    """Get the scouting report for a lead"""
    engine = IntelligenceEngine()

    # Check existence and ownership
    existing = await engine.get_lead(lead_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Lead not found")
    if str(existing.user_id) != str(get_user_id(user)):
        raise HTTPException(status_code=403, detail="Not authorized")

    report = await engine.get_scouting_report(lead_id)
    if not report:
        raise HTTPException(
            status_code=404, detail="Scouting report not found. Run research first."
        )

    return report


@router.get("/leads/{lead_id}/report/debug")
async def debug_scouting_report(lead_id: UUID, user=Depends(get_current_user)):
    """Debug endpoint to see raw report data"""
    from app.database import get_db_session
    from app.models import ScoutingReport

    with get_db_session() as db:
        report = db.query(ScoutingReport).filter(ScoutingReport.lead_id == lead_id).first()
        if not report:
            return {"error": "No report found"}

        return {
            "id": str(report.id),
            "lead_id": str(report.lead_id),
            "executive_summary": report.executive_summary,
            "recommended_approach": report.recommended_approach,
            "communication_tips": report.communication_tips,
            "professional_background": report.professional_background,
            "personality_profile": report.personality_profile,
            "conversation_starters": report.conversation_starters,
            "social_profiles": report.social_profiles,
            "data_sources": report.data_sources,
            "confidence_score": (float(report.confidence_score) if report.confidence_score else 0),
        }


@router.delete("/leads/{lead_id}/report")
async def delete_scouting_report(lead_id: UUID, user=Depends(get_current_user)):
    """Delete a scouting report to allow re-research"""
    engine = IntelligenceEngine()

    # Check existence and ownership
    existing = await engine.get_lead(lead_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Lead not found")
    if str(existing.user_id) != str(get_user_id(user)):
        raise HTTPException(status_code=403, detail="Not authorized")

    success = await engine.delete_scouting_report(lead_id)
    if not success:
        raise HTTPException(status_code=404, detail="Scouting report not found")

    return {"message": "Scouting report deleted. Lead can now be re-researched."}
