"""
User preferences — industry context, location hints (stored on Profile.onboarding_data).
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from typing import Literal

from pydantic import BaseModel, Field

from app.database import get_db_session
from app.features.auth.routes import JWTUser, get_current_user
from app.models.company_dna import CompanyDna
from app.models.profiles import Profile

from .location import detect_user_location_from_ip
from .schemas import IndustryContextRequest, IndustryContextResponse

logger = logging.getLogger(__name__)

router = APIRouter()


def _get_client_ip(x_forwarded_for: str | None) -> str | None:
    if not x_forwarded_for:
        return None
    # First hop in X-Forwarded-For chain
    return x_forwarded_for.split(",")[0].strip() or None


@router.post("/industry-context", response_model=IndustryContextResponse)
async def set_industry_context(
    payload: IndustryContextRequest,
    user: JWTUser = Depends(get_current_user),
):
    """Persist active industry context on the user profile (onboarding_data JSON)."""
    uid = UUID(str(user.id))
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        data = dict(profile.onboarding_data or {})
        data["industry_context"] = payload.industry_id.strip().lower()
        profile.onboarding_data = data
        db.flush()

    return IndustryContextResponse(industry_id=data["industry_context"], detected_location=None)


@router.get("/industry-context", response_model=IndustryContextResponse)
async def get_industry_context(
    user: JWTUser = Depends(get_current_user),
):
    uid = UUID(str(user.id))
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        data = profile.onboarding_data or {}
        iid = (data.get("industry_context") or "automobile").strip().lower()
        loc = data.get("detected_location")
        if isinstance(loc, str):
            loc = loc.strip() or None
        else:
            loc = None
        return IndustryContextResponse(industry_id=iid, detected_location=loc)


class SyncLocationBody(BaseModel):
    ip_hint: str | None = Field(None, description="Optional client IP (usually from frontend)")


class HatchExperienceBody(BaseModel):
    level: Literal["fresher", "junior", "experienced", "veteran"]


@router.post("/sync-location", response_model=IndustryContextResponse)
async def sync_detected_location(
    request: Request,
    user: JWTUser = Depends(get_current_user),
    body: SyncLocationBody = SyncLocationBody(),
):
    """
    Best-effort geolocation from IP; stores city/state on profile for intelligence features.
    """
    uid = UUID(str(user.id))
    fwd = request.headers.get("x-forwarded-for")
    ip = body.ip_hint or _get_client_ip(fwd)
    location = await detect_user_location_from_ip(ip) if ip else None

    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        data = dict(profile.onboarding_data or {})
        if location:
            data["detected_location"] = location
        profile.onboarding_data = data
        db.flush()
        iid = (data.get("industry_context") or "automobile").strip().lower()
        return IndustryContextResponse(
            industry_id=iid, detected_location=data.get("detected_location")
        )


@router.post("/hatch-experience-level")
async def set_hatch_experience_level(
    body: HatchExperienceBody,
    user: JWTUser = Depends(get_current_user),
):
    uid = UUID(str(user.id))
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        data = dict(profile.onboarding_data or {})
        data["hatch_experience_level"] = body.level
        profile.onboarding_data = data
        db.flush()
    return {"success": True, "level": body.level}


@router.get("/company-dna-prefill")
async def get_company_dna_prefill_hints(
    user: JWTUser = Depends(get_current_user),
):
    """Industry label from context + role from profile for Hatch DNA forms."""
    uid = UUID(str(user.id))
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        data = profile.onboarding_data or {}
        industry_id = (data.get("industry_context") or "automobile").strip().lower()
        dna = None
        if profile.organization_id:
            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == profile.organization_id)
                .first()
            )
        return {
            "industry_id": industry_id,
            "role": profile.role,
            "existing_industry": dna.industry if dna else None,
            "existing_company_name": dna.company_name if dna else None,
        }
