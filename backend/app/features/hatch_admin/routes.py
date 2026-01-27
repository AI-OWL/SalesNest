"""
Hatch Admin Routes - Endpoints for configuring Hatch onboarding programs
"""

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth.dependencies import get_current_user

from .ai_insights import HatchInsightsGenerator
from .schemas import (
    ChecklistResponse,
    CompanyDnaCreate,
    CompanyDnaResponse,
    DashboardResponse,
    GenerateInsightsResponse,
    HatchConfigResponse,
    HatchConfigUpdate,
)
from .service import HatchAdminService

logger = logging.getLogger(__name__)

router = APIRouter()


def _get_org_id(user) -> str:
    """Extract org_id from authenticated user. Raises if not owner/admin."""
    service = HatchAdminService()
    profile = service.require_owner_or_admin(str(user.id))
    return profile.organization_id


# --- Company DNA ---


@router.post("/company-dna", response_model=CompanyDnaResponse)
async def upsert_company_dna(
    payload: CompanyDnaCreate,
    user=Depends(get_current_user),
):
    """Create or update Company DNA for the organization."""
    try:
        org_id = _get_org_id(user)
        service = HatchAdminService()
        dna = service.upsert_company_dna(org_id, payload.model_dump(exclude_none=True))
        service.compute_checklist_progress(org_id)
        return dna
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/company-dna", response_model=CompanyDnaResponse)
async def get_company_dna(
    user=Depends(get_current_user),
):
    """Get Company DNA for the organization."""
    try:
        org_id = _get_org_id(user)
        service = HatchAdminService()
        dna = service.get_company_dna(org_id)
        if not dna:
            raise HTTPException(status_code=404, detail="Company DNA not found")
        return dna
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post(
    "/company-dna/generate-insights", response_model=GenerateInsightsResponse
)
async def generate_insights(
    user=Depends(get_current_user),
):
    """Generate AI objections and insights from Company DNA."""
    try:
        org_id = _get_org_id(user)
        service = HatchAdminService()

        dna_data = service.get_dna_data_for_ai(org_id)
        if not dna_data:
            raise HTTPException(
                status_code=400, detail="Create Company DNA first"
            )

        generator = HatchInsightsGenerator()
        objections, insights = await generator.generate_insights(dna_data)

        service.update_dna_ai_fields(org_id, objections, insights)

        return GenerateInsightsResponse(
            ai_generated_objections=objections,
            ai_insights=insights,
        )

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"AI insights generation failed: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to generate insights: {str(e)}"
        )


# --- Hatch Config ---


@router.post("/config", response_model=HatchConfigResponse)
async def update_hatch_config(
    payload: HatchConfigUpdate,
    user=Depends(get_current_user),
):
    """Create or update Hatch configuration. Send only the fields you want to update."""
    try:
        org_id = _get_org_id(user)
        service = HatchAdminService()
        config = service.update_config(org_id, payload.model_dump(exclude_none=True))
        service.compute_checklist_progress(org_id)
        return config
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/config", response_model=HatchConfigResponse)
async def get_hatch_config(
    user=Depends(get_current_user),
):
    """Get Hatch configuration for the organization."""
    try:
        org_id = _get_org_id(user)
        service = HatchAdminService()
        config = service.get_or_create_config(org_id)
        return config
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Checklist ---


@router.get("/checklist", response_model=ChecklistResponse)
async def get_checklist(
    user=Depends(get_current_user),
):
    """Get setup checklist progress."""
    try:
        org_id = _get_org_id(user)
        service = HatchAdminService()
        return service.get_checklist(org_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Curriculum Generation (Stub for Plan 4) ---


@router.post("/generate-curriculum")
async def generate_curriculum(
    user=Depends(get_current_user),
):
    """Trigger AI curriculum generation. Stub for Plan 4."""
    try:
        org_id = _get_org_id(user)
        service = HatchAdminService()

        error = service.check_curriculum_prerequisites(org_id)
        if error:
            raise HTTPException(status_code=400, detail=error)

        service.mark_curriculum_generated(org_id)
        service.compute_checklist_progress(org_id)

        return {
            "success": True,
            "message": "Curriculum generation triggered. Plan 4 will provide full implementation.",
            "curriculum_generated": True,
        }

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Dashboard ---


@router.get("/dashboard", response_model=DashboardResponse)
async def get_dashboard(
    user=Depends(get_current_user),
):
    """Get aggregated dashboard data: checklist status, org info, invited count."""
    try:
        org_id = _get_org_id(user)
        service = HatchAdminService()
        return service.get_dashboard(org_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
