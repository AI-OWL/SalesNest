"""SalesNest admin list of public practice-call leads."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Query

from app.features.landing.practice_leads import list_voice_leads
from app.features.platform_ops.schemas.voice_leads import VoiceLeadListResponse

router = APIRouter(prefix="/voice-leads")


@router.get("", response_model=VoiceLeadListResponse)
def list_voice_leads_endpoint(
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    domain: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
) -> VoiceLeadListResponse:
    payload = list_voice_leads(
        page=page,
        limit=limit,
        domain_id=domain,
        status=status,
        query=q,
    )
    return VoiceLeadListResponse.model_validate(payload)
