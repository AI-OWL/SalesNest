import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from app.features.auth import AuthContext, require_admin
from app.features.hatch_admin.dna_research_pipeline import run_deep_company_research

from .dna_research_tasks import (
    create_research_task,
    get_research_task,
    update_research_task,
)
from .schemas import (
    EnrichCompanyRequest,
    EnrichCompanyResponse,
    ImproveTextRequest,
    ImproveTextResponse,
    InsightsResponse,
    RepAnalysisRequest,
    RepAnalysisResponse,
    ResearchCompanyDnaResponse,
    ResearchCompanyDnaStatusResponse,
)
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


async def _run_dna_research_job(task_id: str, org_id) -> None:
    update_research_task(task_id, status="running", progress_pct=15)
    try:
        insights = await run_deep_company_research(org_id)
        report = (insights or {}).get("company_intelligence_report") or {}
        gen_at = report.get("generated_at") or insights.get("company_intelligence_generated_at")
        update_research_task(
            task_id,
            status="complete",
            progress_pct=100,
            completed_at=gen_at,
        )
    except Exception as e:
        logger.exception("research-company-dna job failed")
        update_research_task(task_id, status="failed", progress_pct=0, error=str(e))


@router.post("/research-company-dna", response_model=ResearchCompanyDnaResponse)
async def post_research_company_dna(
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
):
    """Kick off deep research; poll GET /research-company-dna/status/{task_id}."""
    task_id = create_research_task()
    background_tasks.add_task(_run_dna_research_job, task_id, auth.org_id)
    return ResearchCompanyDnaResponse(task_id=task_id)


@router.get(
    "/research-company-dna/status/{task_id}",
    response_model=ResearchCompanyDnaStatusResponse,
)
async def get_research_company_dna_status(
    task_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    _ = auth
    row = get_research_task(task_id)
    if not row:
        raise HTTPException(status_code=404, detail="Unknown task")
    status = row.get("status") or "pending"
    if status not in ("pending", "running", "complete", "failed"):
        status = "failed"
    return ResearchCompanyDnaStatusResponse(
        status=status,  # type: ignore[arg-type]
        progress_pct=int(row.get("progress_pct") or 0),
        error=row.get("error"),
        generated_at=row.get("completed_at"),
    )
