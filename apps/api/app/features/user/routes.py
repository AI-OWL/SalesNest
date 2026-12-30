"""
User preferences — industry context, location hints (stored on Profile.onboarding_data).
"""

from __future__ import annotations

import logging
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.database import get_db_session
from app.features.auth.routes import JWTUser, get_current_user
from app.models.company_dna import CompanyDna
from app.models.profiles import Profile

from .industry_resolution import onboarding_industry_context_id
from .location import detect_user_location_from_ip
from .schemas import IndustryContextRequest, IndustryContextResponse

INDUSTRY_LOCKED_MESSAGE = (
    "Industry is set from your signup and cannot be changed here. "
    "Contact an administrator if your business focus has changed."
)

logger = logging.getLogger(__name__)

router = APIRouter()


def _get_client_ip(x_forwarded_for: str | None) -> str | None:
    if not x_forwarded_for:
        return None
    # First hop in X-Forwarded-For chain
    return x_forwarded_for.split(",")[0].strip() or None


@router.post("/industry-context", response_model=IndustryContextResponse)
def set_industry_context(
    payload: IndustryContextRequest,
    user: JWTUser = Depends(get_current_user),
):
    """
    Persist industry context — only allowed before onboarding locks it.
    After signup, industry is fixed; use admin tools to change org DNA if needed.
    """
    uid = UUID(str(user.id))
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        data = dict(profile.onboarding_data or {})
        if profile.onboarding_completed or data.get("industry_locked"):
            raise HTTPException(status_code=403, detail=INDUSTRY_LOCKED_MESSAGE)
        data["industry_context"] = payload.industry_id.strip().lower().replace("-", "_")
        profile.onboarding_data = data
        db.flush()

    return IndustryContextResponse(
        industry_id=data["industry_context"],
        industry_label=data.get("industry_label"),
        detected_location=None,
        industry_locked=False,
    )


@router.get("/industry-context", response_model=IndustryContextResponse)
def get_industry_context(
    user: JWTUser = Depends(get_current_user),
):
    uid = UUID(str(user.id))
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        data = profile.onboarding_data or {}
        iid = onboarding_industry_context_id(data)
        label = data.get("industry_label")
        if isinstance(label, str):
            label = label.strip() or None
        else:
            label = None
        loc = data.get("detected_location")
        if isinstance(loc, str):
            loc = loc.strip() or None
        else:
            loc = None
        locked = bool(profile.onboarding_completed or data.get("industry_locked"))
        return IndustryContextResponse(
            industry_id=iid,
            industry_label=label,
            detected_location=loc,
            industry_locked=locked,
        )


class SyncLocationBody(BaseModel):
    ip_hint: Optional[str] = Field(None, description="Optional client IP (usually from frontend)")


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

    def _persist():
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == uid).first()
            if not profile:
                raise HTTPException(status_code=404, detail="Profile not found")
            data = dict(profile.onboarding_data or {})
            if location:
                data["detected_location"] = location
            profile.onboarding_data = data
            db.flush()
            iid = onboarding_industry_context_id(data)
            lab = data.get("industry_label")
            if isinstance(lab, str):
                lab = lab.strip() or None
            else:
                lab = None
            locked = bool(profile.onboarding_completed or data.get("industry_locked"))
            return IndustryContextResponse(
                industry_id=iid,
                industry_label=lab,
                detected_location=data.get("detected_location"),
                industry_locked=locked,
            )

    return await run_in_threadpool(_persist)


@router.post("/hatch-experience-level")
def set_hatch_experience_level(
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
def get_company_dna_prefill_hints(
    user: JWTUser = Depends(get_current_user),
):
    """Industry label from context + role from profile for Hatch DNA forms."""
    uid = UUID(str(user.id))
    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == uid).first()
        if not profile:
            raise HTTPException(status_code=404, detail="Profile not found")
        data = profile.onboarding_data or {}
        industry_id = onboarding_industry_context_id(data)
        dna = None
        if profile.organization_id:
            from app.features.auth.store_access import active_org_id

            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == active_org_id(profile, db))
                .first()
            )
        label = data.get("industry_label")
        if isinstance(label, str):
            label = label.strip() or None
        else:
            label = None
        return {
            "industry_id": industry_id,
            "industry_label": label,
            "role": profile.role,
            "existing_industry": dna.industry if dna else None,
            "existing_company_name": dna.company_name if dna else None,
        }
