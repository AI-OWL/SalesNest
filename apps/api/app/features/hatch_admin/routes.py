"""
Hatch Admin Routes - Endpoints for configuring Hatch onboarding programs
"""

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Body,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
)
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from app.database import get_db_session
from app.features.auth import AuthContext, require_admin
from app.features.hatch_ai.deep_enrichment import (
    get_crm_enrichment_status_for_admin,
    get_dna_enrichment_status,
    merge_crm_enrichment_org_settings,
    run_admin_crm_enrichment_job,
)
from app.models import CRMConnection, HatchModuleGenerationJob
from app.voice.training_call_type import CallTypeLiteral

from .ai_company_analyzer import CompanyAnalyzer
from .ai_insights import HatchInsightsGenerator
from .assigned_scenario_schemas import (
    AssignedScenarioDetailResponse,
    AssignedScenarioListResponse,
    CreateAssignedScenarioRequest,
    CreateAssignedScenarioResponse,
    ScenarioPracticeStatusResponse,
    TrainingScenarioStartersResponse,
    UpdateAssignedScenarioAssigneesRequest,
)
from .assigned_scenarios import AssignedScenarioService
from .dna_course_generator import OpenAIRateLimitError
from .dna_module_generation_pipeline import execute_dna_course_module_generation
from .dna_module_generation_sqs import (
    enqueue_dna_module_generation_message,
    sqs_dna_generation_enabled,
)
from .doc_extract import (
    ALLOWED_CONTENT_TYPES,
    ALLOWED_EXTENSIONS,
    MAX_FILE_SIZE_BYTES,
    extract_text,
)
from .schemas import (
    AnalyzeCompanyRequest,
    AnalyzeCompanyResponse,
    ChecklistResponse,
    CompanyDnaCreate,
    CompanyDnaResponse,
    CoursePreviewResponse,
    CrmEnrichmentStartRequest,
    CrmEnrichmentStartResponse,
    CrmEnrichmentStatusResponse,
    DashboardResponse,
    DnaEnrichmentStatusResponse,
    DnaModuleGenerationJobStatusResponse,
    EnhancedDashboardResponse,
    ExtractDocumentResponse,
    GenerateInsightsResponse,
    HatchConfigResponse,
    HatchConfigUpdate,
    HatchCourseEnrollRequest,
    HatchCourseEnrollResponse,
    UploadDocumentResponse,
)
from .service import HatchAdminService

logger = logging.getLogger(__name__)

router = APIRouter()


# --- Company Information ---


@router.post("/company-dna", response_model=CompanyDnaResponse)
def upsert_company_dna(
    payload: CompanyDnaCreate,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
):
    """Create or update Company Information for the organization."""
    service = HatchAdminService()
    dna = service.upsert_company_dna(auth.org_id, payload.model_dump(exclude_none=True))
    service.compute_checklist_progress(auth.org_id)

    from hatch.new_hire_program import schedule_new_hire_program_sync

    schedule_new_hire_program_sync(background_tasks, auth.org_id, auth.user_id)
    return dna


@router.post("/new-hire-program/ensure")
async def ensure_new_hire_program_route(
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
    payload: Optional[Dict[str, Any]] = Body(None),
):
    """
    Create or refresh the org Sales Ramp (new-hire) course from Company Information.
    Scaffolding is synchronous; lesson content for all 13 modules runs in the background.

    Optional JSON body:
      - display_title: admin-facing course name (preferred over `{org}_new_hire` slug)
      - create_new: if true, always insert a new course (wizard) instead of reusing the singleton
    """
    from hatch.new_hire_program import (
        ensure_new_hire_program,
        schedule_new_hire_content_from_result,
    )

    body = payload if isinstance(payload, dict) else {}
    display_title = body.get("display_title")
    if isinstance(display_title, str):
        display_title = display_title.strip()[:255] or None
    else:
        display_title = None
    create_new = bool(body.get("create_new"))

    try:
        result = await ensure_new_hire_program(
            auth.org_id,
            auth.user_id,
            background_content=True,
            display_title=display_title,
            create_new=create_new,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.exception("ensure_new_hire_program failed")
        raise HTTPException(
            status_code=500,
            detail=(
                "Generation didn't complete. This is on our side, not your setup. "
                "Try again, and contact support if it keeps failing."
            ),
        ) from e

    schedule_new_hire_content_from_result(background_tasks, auth.org_id, result)
    return result


@router.get("/new-hire-program/content-status")
def new_hire_content_status_route(
    auth: AuthContext = Depends(require_admin()),
):
    """Poll background new-hire lesson content generation (first login / DNA sync)."""
    from hatch.new_hire_program.service import get_new_hire_content_job

    job = get_new_hire_content_job(auth.org_id)
    if not job:
        return {"status": "idle", "modules_done": 0, "modules_total": 0, "percent": 0}
    total = int(job.get("modules_total") or 0)
    done = int(job.get("modules_done") or 0)
    percent = round((done / total) * 100) if total > 0 else 0
    return {
        "status": job.get("status") or "idle",
        "course_id": job.get("course_id"),
        "modules_done": done,
        "modules_total": total,
        "percent": percent,
        "error": job.get("error"),
    }


@router.get("/new-hire-program")
def get_new_hire_program_route(
    auth: AuthContext = Depends(require_admin()),
):
    """Return the org new-hire program course (Sales Ramp) if it exists."""
    from hatch.new_hire_program.service import _find_new_hire_course

    from app.features.hatch_courses.service import HatchCourseService

    with get_db_session() as db:
        row = _find_new_hire_course(db, auth.org_id)
        course_id = row.id if row else None
    if not course_id:
        raise HTTPException(status_code=404, detail="New hire program not created yet")
    course = HatchCourseService().get_course(course_id)
    return course


@router.get("/company-dna", response_model=CompanyDnaResponse)
async def get_company_dna(
    auth: AuthContext = Depends(require_admin()),
):
    """Get Company Information for the organization."""
    service = HatchAdminService()
    dna = await run_in_threadpool(service.get_company_dna, auth.org_id)
    if not dna:
        raise HTTPException(status_code=404, detail="Company Information not found")
    return dna


@router.get("/dna-enrichment-status/{organization_id}", response_model=DnaEnrichmentStatusResponse)
def dna_enrichment_status(
    organization_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    """Post-onboarding deep DNA + product enrichment job status (org settings)."""
    if not auth.org_id or auth.org_id != organization_id:
        raise HTTPException(status_code=403, detail="Not allowed for this organization")
    data = get_dna_enrichment_status(organization_id)
    return DnaEnrichmentStatusResponse(organization_id=organization_id, **data)


@router.post("/crm-enrichment/start", response_model=CrmEnrichmentStartResponse)
def start_crm_enrichment(
    body: CrmEnrichmentStartRequest,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
):
    """
    Run CRMAgent in the background: pull CRM deals, extract signals, update
    company_dna.ai_insights.crm_enrichment and hatch_config.common_objections.
    """
    with get_db_session() as db:
        conn = (
            db.query(CRMConnection)
            .filter(
                CRMConnection.organization_id == auth.org_id,
                CRMConnection.status == "connected",
                CRMConnection.provider.in_(("hubspot", "salesforce")),
            )
            .first()
        )
        if not conn or not conn.credentials_encrypted:
            raise HTTPException(
                status_code=400,
                detail="No CRM connected for this organization",
            )

    ts = datetime.now(timezone.utc).isoformat()
    merge_crm_enrichment_org_settings(
        auth.org_id,
        {
            "status": "pending",
            "timeline_days": body.timeline_days,
            "started_at": ts,
            "updated_at": ts,
            "deals_analyzed": 0,
            "objections_found": 0,
            "win_rate": 0.0,
            "error": None,
        },
    )
    background_tasks.add_task(
        run_admin_crm_enrichment_job,
        auth.org_id,
        body.timeline_days,
    )
    return CrmEnrichmentStartResponse(timeline_days=body.timeline_days)


@router.get("/crm-enrichment/status", response_model=CrmEnrichmentStatusResponse)
def get_crm_enrichment_status(
    auth: AuthContext = Depends(require_admin()),
):
    """Status of the on-demand CRM deal enrichment job (org settings crm_enrichment)."""
    data = get_crm_enrichment_status_for_admin(auth.org_id)
    return CrmEnrichmentStatusResponse(**data)


@router.post("/company-dna/upload-document", response_model=UploadDocumentResponse)
async def upload_company_document(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_admin()),
):
    """Upload a company document (PDF or DOCX); extract text for Company Information context."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename")
    ext = "." + file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type. Use PDF or DOCX.",
        )
    content = await file.read()
    if len(content) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"File too large. Max size is {MAX_FILE_SIZE_BYTES // (1024 * 1024)} MB.",
        )
    content_type = file.content_type or ""
    if content_type and content_type not in ALLOWED_CONTENT_TYPES:
        content_type = "application/octet-stream"
    text = extract_text(file.filename, content, content_type)
    if not text or not text.strip():
        raise HTTPException(
            status_code=422,
            detail="Could not extract text from this file. Try a different PDF or DOCX.",
        )
    return UploadDocumentResponse(extracted_text=text.strip())


@router.post("/company-dna/generate-insights", response_model=GenerateInsightsResponse)
async def generate_insights(
    auth: AuthContext = Depends(require_admin()),
):
    """Generate AI objections and insights from Company Information."""
    service = HatchAdminService()

    dna_data = service.get_dna_data_for_ai(auth.org_id)
    if not dna_data:
        raise HTTPException(status_code=400, detail="Create Company Information first")

    try:
        generator = HatchInsightsGenerator()
        objections, insights = await generator.generate_insights(dna_data)
        service.update_dna_ai_fields(auth.org_id, objections, insights)

        return GenerateInsightsResponse(
            ai_generated_objections=objections,
            ai_insights=insights,
        )
    except Exception as e:
        logger.error(f"AI insights generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to generate insights: {str(e)}")


# --- AI Company Analyzer ---


@router.post("/analyze-company", response_model=AnalyzeCompanyResponse)
async def analyze_company(
    payload: AnalyzeCompanyRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Analyze company information and infer a full profile using AI."""
    try:
        analyzer = CompanyAnalyzer()
        result = await analyzer.analyze(
            company_name=payload.company_name,
            website_url=payload.website_url,
            product_description=payload.product_description,
            value_proposition=payload.value_proposition,
            document_text=payload.document_text,
            additional_urls=payload.additional_urls,
        )
        return AnalyzeCompanyResponse(**result)
    except Exception as e:
        logger.error(f"Company analysis failed: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to analyze company: {str(e)}")


@router.post("/extract-document", response_model=ExtractDocumentResponse)
async def extract_document(
    file: UploadFile,
    auth: AuthContext = Depends(require_admin()),
):
    """Extract text from an uploaded PDF or DOCX (same engine as Company Information upload). Max 10MB."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")

    contents = await file.read()
    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large. Max 10MB.")

    filename_lower = file.filename.lower()
    ext = "." + file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload PDF or DOCX.",
        )

    content_type = file.content_type or ""
    if content_type and content_type not in ALLOWED_CONTENT_TYPES:
        content_type = "application/octet-stream"

    try:
        text = extract_text(file.filename, contents, content_type)
    except Exception as e:
        logger.error(f"Document extraction failed: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to extract text: {str(e)}") from e

    if not text or not text.strip():
        raise HTTPException(
            status_code=422,
            detail="Could not extract text from this file. Try a different PDF or DOCX.",
        )

    text = text.strip()[:30000]
    source_type = "pdf" if filename_lower.endswith(".pdf") else "docx"

    return ExtractDocumentResponse(
        text=text,
        char_count=len(text),
        source_type=source_type,
    )


# --- Hatch Config ---


@router.post("/config", response_model=HatchConfigResponse)
def update_hatch_config(
    payload: HatchConfigUpdate,
    auth: AuthContext = Depends(require_admin()),
):
    """Create or update Hatch configuration. Send only the fields you want to update."""
    service = HatchAdminService()
    config = service.update_config(auth.org_id, payload.model_dump(exclude_none=True))
    service.compute_checklist_progress(auth.org_id)
    return config


@router.get("/config", response_model=HatchConfigResponse)
async def get_hatch_config(
    auth: AuthContext = Depends(require_admin()),
):
    """Get Hatch configuration for the organization."""
    service = HatchAdminService()
    return await run_in_threadpool(service.get_or_create_config, auth.org_id)


# --- Checklist ---


@router.get("/checklist", response_model=ChecklistResponse)
async def get_checklist(
    auth: AuthContext = Depends(require_admin()),
):
    """Get setup checklist progress."""
    service = HatchAdminService()
    return await run_in_threadpool(service.get_checklist, auth.org_id)


# --- Curriculum Generation (Stub for Plan 4) ---


@router.post("/generate-curriculum")
def generate_curriculum(
    auth: AuthContext = Depends(require_admin()),
):
    """Trigger AI curriculum generation. Stub for Plan 4."""
    service = HatchAdminService()

    error = service.check_curriculum_prerequisites(auth.org_id)
    if error:
        raise HTTPException(status_code=400, detail=error)

    service.mark_curriculum_generated(auth.org_id)
    service.compute_checklist_progress(auth.org_id)

    return {
        "success": True,
        "message": "Curriculum generation triggered. Plan 4 will provide full implementation.",
        "curriculum_generated": True,
    }


# --- Dashboard ---


@router.get("/dashboard", response_model=DashboardResponse)
async def get_dashboard(
    auth: AuthContext = Depends(require_admin()),
):
    """Get aggregated dashboard data: checklist status, org info, invited count."""
    service = HatchAdminService()
    return await run_in_threadpool(service.get_dashboard, auth.org_id)


@router.get("/dashboard/enhanced", response_model=EnhancedDashboardResponse)
async def get_enhanced_dashboard(
    auth: AuthContext = Depends(require_admin()),
):
    """Get enhanced dashboard data with team stats and course summary."""
    service = HatchAdminService()
    return await run_in_threadpool(service.get_enhanced_dashboard, auth.org_id, auth.user_id)


# --- Course Preview ---


@router.get("/course-preview", response_model=CoursePreviewResponse)
async def get_course_preview(
    auth: AuthContext = Depends(require_admin()),
):
    """Get active course with all modules and content for admin preview."""
    service = HatchAdminService()
    preview = await run_in_threadpool(service.get_course_preview, auth.org_id)
    if not preview:
        raise HTTPException(status_code=404, detail="No active course found")
    return preview


@router.post("/course/generate-modules")
async def generate_course_modules_from_dna(
    auth: AuthContext = Depends(require_admin()),
):
    """
    Build draft course modules from Company Information + static block flows.

    If `DNA_MODULE_GENERATION_SQS_QUEUE_URL` is set, returns **202** with `job_id` and the
    client should poll GET `/course/generate-modules/jobs/{job_id}` until `succeeded`.
    Otherwise runs synchronously (same response body as before).
    """
    admin = HatchAdminService()
    dna_model = admin.get_company_dna(auth.org_id)
    if not dna_model or dna_model.is_prefilled:
        raise HTTPException(status_code=400, detail="Complete Company Information first")

    if sqs_dna_generation_enabled():
        job_id: UUID | None = None
        try:
            with get_db_session() as db:
                job = HatchModuleGenerationJob(
                    organization_id=auth.org_id,
                    initiated_by_id=auth.user_id,
                    status="queued",
                )
                db.add(job)
                db.flush()
                job_id = job.id
            enqueue_dna_module_generation_message(job_id, auth.org_id, auth.user_id)
        except Exception as e:
            logger.exception("Failed to enqueue DNA module generation: %s", e)
            if job_id:
                try:
                    fail_msg = f"Queue error: {e}"[:8000]
                    with get_db_session() as db:
                        row = (
                            db.query(HatchModuleGenerationJob)
                            .filter(HatchModuleGenerationJob.id == job_id)
                            .first()
                        )
                        if row:
                            row.status = "failed"
                            row.error_detail = fail_msg
                except Exception:
                    logger.exception("Could not mark job %s failed after enqueue error", job_id)
            raise HTTPException(
                status_code=503,
                detail=(
                    "Could not queue module generation. Check SQS queue URL, IAM permissions "
                    "(sqs:SendMessage), and worker process."
                ),
            ) from e
        status_path = f"/api/hatch/admin/course/generate-modules/jobs/{job_id}"
        return JSONResponse(
            status_code=202,
            content={
                "queued": True,
                "job_id": str(job_id),
                "status_url": status_path,
                "message": "Generation queued. Poll status_url until status is succeeded.",
            },
        )

    try:
        return await execute_dna_course_module_generation(auth.org_id, auth.user_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except OpenAIRateLimitError as e:
        logger.warning("DNA course scaffolding rate limited: %s", e)
        raise HTTPException(
            status_code=429,
            detail=(
                "OpenAI returned too many requests (rate limit). Wait 1–2 minutes and click "
                "generate again; if this persists, increase your usage tier at platform.openai.com."
            ),
        )
    except Exception as e:
        logger.error("DNA course scaffolding failed: %s", e)
        raise HTTPException(status_code=500, detail="Module generation failed. Try again.")


@router.get(
    "/course/generate-modules/jobs/{job_id}",
    response_model=DnaModuleGenerationJobStatusResponse,
)
def get_dna_module_generation_job_status(
    job_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    """Poll job status after receiving 202 from POST /course/generate-modules."""
    with get_db_session() as db:
        job = (
            db.query(HatchModuleGenerationJob)
            .filter(
                HatchModuleGenerationJob.id == job_id,
                HatchModuleGenerationJob.organization_id == auth.org_id,
            )
            .first()
        )
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return DnaModuleGenerationJobStatusResponse(
        job_id=str(job.id),
        status=job.status,
        course_id=str(job.result_course_id) if job.result_course_id else None,
        modules_count=job.modules_count,
        error=job.error_detail,
    )


@router.post("/courses/{course_id}/enroll", response_model=HatchCourseEnrollResponse)
def enroll_profiles_in_hatch_course(
    course_id: str,
    payload: HatchCourseEnrollRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """
    Enroll organization profiles in a specific Hatch course.

    Enrollments are stored in `hatch_enrollments` keyed by (user_id, course_id).
    Assigning a course does not alter other enrollments — a learner may have multiple
    courses enrolled or in progress at the same time.
    """
    try:
        cid = UUID(course_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail="Invalid course_id") from e

    service = HatchAdminService()
    out = service.enroll_profiles_in_hatch_course(auth.org_id, cid, list(payload.profile_ids))
    if out is None:
        raise HTTPException(status_code=404, detail="Course not found")
    if out.get("error") == "archived":
        raise HTTPException(status_code=400, detail="Cannot enroll in an archived Hatch course")
    try:
        from app.models import Profile
        from app.models.hatch_courses import HatchCourse
        from app.services.email_service import send_course_assigned_email

        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == cid).first()
            if course:
                module_count = len(course.modules)
                est_minutes = module_count * 20
                course_title = course.title or "Course"
                course_description = course.description or ""
                course_id_str = str(cid)
                for pid in payload.profile_ids:
                    profile = db.query(Profile).filter(Profile.id == pid).first()
                    if not profile or not (profile.email or "").strip():
                        continue
                    send_course_assigned_email(
                        to_email=(profile.email or "").strip(),
                        rep_name=profile.full_name or "",
                        course_title=course_title,
                        course_description=course_description,
                        course_id=course_id_str,
                        module_count=module_count,
                        est_minutes=est_minutes,
                    )
    except Exception as e:
        logger.debug("Course assigned email(s) failed (non-fatal): %s", e)

    try:
        from app.features.work_board.service import WorkBoardService
        from app.models.hatch_courses import HatchCourse

        with get_db_session() as db:
            course = db.query(HatchCourse).filter(HatchCourse.id == cid).first()
            course_title = course.title or "Course" if course else "Course"
        assignments = [
            (UUID(r["profile_id"]), UUID(r["enrollment_id"]))
            for r in out.get("results", [])
            if r.get("outcome") in ("enrolled", "reactivated") and r.get("enrollment_id")
        ]
        WorkBoardService().create_course_assignment_items(
            organization_id=auth.org_id,
            course_id=cid,
            course_title=course_title,
            assignments=assignments,
            assigned_by_id=auth.user_id,
        )
    except Exception as e:
        logger.debug("Work Board course assignment sync failed (non-fatal): %s", e)

    return out


# --- Dev Tools ---


@router.post("/dev/reset-full")
def dev_reset_full(
    include_company_dna: bool = False,
    auth: AuthContext = Depends(require_admin()),
):
    """DEV ONLY: Reset all Hatch admin setup to test the full flow again."""
    service = HatchAdminService()
    result = service.dev_reset_full(auth.org_id, include_company_dna)
    service.compute_checklist_progress(auth.org_id)
    return result


@router.post("/dev/reset-curriculum")
def dev_reset_curriculum(
    auth: AuthContext = Depends(require_admin()),
):
    """DEV ONLY: Archive course and reset curriculum step to create a new course."""
    service = HatchAdminService()
    result = service.dev_reset_curriculum(auth.org_id)
    service.compute_checklist_progress(auth.org_id)
    return result


@router.post("/dev/self-enroll")
def dev_self_enroll(
    course_id: str = None,
    auth: AuthContext = Depends(require_admin()),
):
    """DEV ONLY: Enroll current admin user in a course to test learning experience."""
    service = HatchAdminService()
    result = service.dev_self_enroll(auth.user_id, auth.org_id, course_id)
    if not result:
        raise HTTPException(status_code=404, detail="No active course found")
    return result


@router.get("/training-scenarios", response_model=AssignedScenarioListResponse)
def list_training_scenarios(auth: AuthContext = Depends(require_admin())):
    """Admin-created Training Hub scenarios assigned to teammates."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    return AssignedScenarioService().list_for_org(auth.org_id)


@router.get("/training-scenarios/starters", response_model=TrainingScenarioStartersResponse)
def training_scenario_starters(auth: AuthContext = Depends(require_admin())):
    """Situation chips for create-scenario, grounded in Company Information and existing scenarios."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    return AssignedScenarioService().starters_for_org(auth.org_id)


@router.get("/training-scenarios/practice-status", response_model=ScenarioPracticeStatusResponse)
def training_scenario_practice_status(
    scenario_id: str = Query(..., min_length=1, max_length=120),
    call_type: Optional[CallTypeLiteral] = Query(None),
    auth: AuthContext = Depends(require_admin()),
):
    """Who already practiced this hub card, plus their best score."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    try:
        return AssignedScenarioService().practice_status(auth.org_id, scenario_id, call_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/training-scenarios/{scenario_id}", response_model=AssignedScenarioDetailResponse)
def get_training_scenario(
    scenario_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    try:
        row = AssignedScenarioService().get_one(auth.org_id, scenario_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return AssignedScenarioDetailResponse(scenario=row)


@router.post("/training-scenarios", response_model=CreateAssignedScenarioResponse)
async def create_training_scenario(
    payload: CreateAssignedScenarioRequest,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    try:
        row = await AssignedScenarioService().create_and_assign(
            auth.org_id,
            auth.user_id,
            payload.confirmed_scenario,
            payload.assignee_ids,
            payload.call_type,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return CreateAssignedScenarioResponse(scenario=row)


@router.patch(
    "/training-scenarios/{scenario_id}/assignees", response_model=CreateAssignedScenarioResponse
)
def update_training_scenario_assignees(
    scenario_id: UUID,
    payload: UpdateAssignedScenarioAssigneesRequest,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    try:
        row = AssignedScenarioService().replace_assignees(
            auth.org_id, auth.user_id, scenario_id, payload.assignee_ids, payload.call_type
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return CreateAssignedScenarioResponse(scenario=row)


@router.delete("/training-scenarios/{scenario_id}")
def deactivate_training_scenario(
    scenario_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="Organization required")
    try:
        AssignedScenarioService().deactivate(auth.org_id, scenario_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"ok": True}
