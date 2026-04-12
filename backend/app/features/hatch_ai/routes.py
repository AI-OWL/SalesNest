import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, require_admin

from .schemas import (
    EnrichCompanyRequest,
    EnrichCompanyResponse,
    ImproveTextRequest,
    ImproveTextResponse,
    InsightsResponse,
    ModulePracticeScenarioRequest,
    ModulePracticeScenarioResponse,
    RepAnalysisRequest,
    RepAnalysisResponse,
)
from .module_practice import generate_module_practice_scenario
from .service import enrich_company, improve_text, owner_insights, rep_analysis

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/enrich-company", response_model=EnrichCompanyResponse)
async def post_enrich_company(
    payload: EnrichCompanyRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Web + AI enrichment from company website/name (Perplexity + OpenAI structuring)."""
    try:
        return await enrich_company(payload.company_name, payload.website)
    except ValueError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.exception("enrich-company failed")
        raise HTTPException(status_code=500, detail="Enrichment failed") from e


@router.post("/improve-text", response_model=ImproveTextResponse)
async def post_improve_text(
    payload: ImproveTextRequest,
    auth: AuthContext = Depends(require_admin()),
):
    try:
        text = await improve_text(payload.text, payload.context)
        return ImproveTextResponse(improved=text)
    except ValueError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.exception("improve-text failed")
        raise HTTPException(status_code=500, detail="Improvement failed") from e


@router.post("/insights", response_model=InsightsResponse)
async def post_insights(
    auth: AuthContext = Depends(require_admin()),
):
    return await owner_insights(auth.org_id)


@router.post("/rep-analysis", response_model=RepAnalysisResponse)
async def post_rep_analysis(
    payload: RepAnalysisRequest,
    auth: AuthContext = Depends(require_admin()),
):
    return await rep_analysis(auth.org_id, payload.user_id)


@router.post(
    "/generate-module-practice-scenario/{module_id}",
    response_model=ModulePracticeScenarioResponse,
)
async def post_generate_module_practice_scenario(
    module_id: UUID,
    payload: ModulePracticeScenarioRequest = ModulePracticeScenarioRequest(),
    auth: AuthContext = Depends(require_admin()),
):
    """LLM-generated scenario aligned to a module's blocks (admin)."""
    try:
        scenario = await generate_module_practice_scenario(
            auth, module_id, payload.industry_id.strip().lower() or "automobile"
        )
        return ModulePracticeScenarioResponse(scenario=scenario)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.exception("generate-module-practice-scenario failed")
        raise HTTPException(status_code=500, detail=str(e)) from e
