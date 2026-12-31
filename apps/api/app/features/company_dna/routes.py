"""REST API for SalesNest Company Information (workspace-scoped)."""

from __future__ import annotations

import json
import logging
from typing import List, Optional
from urllib.parse import urlparse
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from app.features.auth import AuthContext
from app.features.company_dna.deps import require_manager
from app.features.company_dna.library_course_hatch_persist import (
    resolve_user_course_title,
    title_from_wizard_brief,
)
from app.features.company_dna.library_course_jobs import (
    create_library_course_job,
    get_library_course_job,
    list_active_library_course_jobs,
    run_library_course_job,
)
from app.features.company_dna.library_course_wizard import (
    improve_wizard_field,
    plan_library_course_outline,
    preview_library_lesson_plans,
    suggest_course_details,
)
from app.features.company_dna.library_hatch_wizard import (
    extract_document_excerpt_bytes,
    run_library_hatch_wizard_step,
)
from app.features.company_dna.onboarding_gap_fill_eval import evaluate_onboarding_gap_fill
from app.features.company_dna.profile_strength import (
    compute_profile_strength_gaps,
    run_profile_strength_step,
)
from app.features.company_dna.schemas import (
    AddTextBody,
    AddUrlBody,
    AnalyzeFileResponse,
    CompanyDnaPatch,
    CompanyDnaWire,
    LibraryCourseImproveFieldRequest,
    LibraryCourseImproveFieldResponse,
    LibraryCourseJobStartResponse,
    LibraryCourseJobStatusResponse,
    LibraryCoursePlanOutlineRequest,
    LibraryCoursePlanOutlineResponse,
    LibraryCourseSuggestDetailsRequest,
    LibraryCourseSuggestDetailsResponse,
    LibraryHatchWizardExtractResponse,
    LibraryHatchWizardStepRequest,
    LibraryHatchWizardStepResponse,
    LibraryLessonPreviewRequest,
    LibraryLessonPreviewResponse,
    ModuleSuggestion,
    OnboardingGapFillEvalRequest,
    OnboardingGapFillEvalResponse,
    ProfileStrengthGapsResponse,
    ProfileStrengthStepRequest,
    ProfileStrengthStepResponse,
    RefreshDnaFromCrmRequest,
    RefreshDnaFromCrmResponse,
    RefreshDnaFromCrmStatusResponse,
    RegenerateJobResponse,
    SectionUpdateBody,
)
from app.features.company_dna.service import _REGEN_JOBS, CompanyDnaSalesnestService
from app.features.intelligence.search.scraper import WebScraper
from app.lib.human_copy import sanitize_library_course_start_inputs

logger = logging.getLogger(__name__)


def _normalize_company_dna_url(raw: str) -> str:
    t = (raw or "").strip()
    if not t:
        raise ValueError("URL is required")
    if not t.startswith(("http://", "https://")):
        t = "https://" + t
    p = urlparse(t)
    if not p.netloc or "." not in p.netloc.split(":")[0]:
        raise ValueError("Enter a valid website URL (for example https://company.com).")
    return t.split("#")[0]


router = APIRouter()
_service = CompanyDnaSalesnestService()


def _schedule_new_hire_program_sync(
    background_tasks: BackgroundTasks,
    organization_id: UUID,
    user_id: UUID,
) -> None:
    """Keep Sales Ramp in sync after Company Information changes (shell fast, content in background)."""
    try:
        from app.bootstrap_paths import ensure_hatch_importable

        ensure_hatch_importable()
        from hatch.new_hire_program import schedule_new_hire_program_sync

        schedule_new_hire_program_sync(background_tasks, organization_id, user_id)
    except Exception:
        logger.warning(
            "Failed to schedule Sales Ramp sync after Company Information update",
            exc_info=True,
        )


@router.get("", response_model=CompanyDnaWire)
async def get_company_dna(auth: AuthContext = Depends(require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    return await run_in_threadpool(_service.get_or_create, auth.org_id)


@router.patch("", response_model=CompanyDnaWire)
async def patch_company_dna(
    body: CompanyDnaPatch,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    wire = await run_in_threadpool(_service.patch, auth.org_id, body)
    _schedule_new_hire_program_sync(background_tasks, auth.org_id, auth.user_id)
    return wire


@router.post("/refresh-from-crm", response_model=RefreshDnaFromCrmResponse)
async def refresh_dna_from_crm(
    body: RefreshDnaFromCrmRequest,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_manager()),
):
    """Re-pull CRM objections/contacts, update DNA, and mark draft modules stale until regenerated."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")

    from app.features.company_dna.crm_refresh import (
        run_refresh_dna_from_crm_job,
        start_refresh_dna_from_crm,
    )

    try:
        meta = await run_in_threadpool(
            start_refresh_dna_from_crm,
            auth.org_id,
            body.timeline_days,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    background_tasks.add_task(run_refresh_dna_from_crm_job, auth.org_id, body.timeline_days)

    return RefreshDnaFromCrmResponse(
        status=meta["status"],
        timeline_days=meta["timeline_days"],
        modules_marked_stale=meta["modules_marked_stale"],
        message=(
            f"Refreshing DNA from CRM. {meta['modules_marked_stale']} draft module(s) "
            "will need regeneration to use the new context."
        ),
    )


@router.get("/refresh-from-crm/status", response_model=RefreshDnaFromCrmStatusResponse)
def refresh_dna_from_crm_status(auth: AuthContext = Depends(require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")

    from app.features.company_dna.crm_refresh import (
        count_stale_draft_modules,
        get_dna_crm_refresh_settings,
    )
    from app.features.hatch_ai.deep_enrichment import get_crm_enrichment_status_for_admin

    refresh = get_dna_crm_refresh_settings(auth.org_id)
    crm = get_crm_enrichment_status_for_admin(auth.org_id)
    remaining = count_stale_draft_modules(auth.org_id)

    status = str(refresh.get("status") or crm.get("status") or "not_started")
    return RefreshDnaFromCrmStatusResponse(
        status=status,
        timeline_days=int(refresh.get("timeline_days") or crm.get("timeline_days") or 90),
        modules_marked_stale=int(refresh.get("modules_marked_stale") or 0),
        modules_stale_remaining=remaining,
        objections_found=int(crm.get("objections_found") or 0),
        deals_analyzed=int(crm.get("deals_analyzed") or 0),
        updated_at=refresh.get("updated_at") or crm.get("updated_at"),
        error=refresh.get("error") or crm.get("error"),
    )


@router.post("/regenerate", response_model=RegenerateJobResponse)
async def regenerate_company_dna(auth: AuthContext = Depends(require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    job_id = await run_in_threadpool(_service.start_regenerate_job, auth.org_id)
    return RegenerateJobResponse(job_id=job_id)


@router.post("/analyze-file", response_model=AnalyzeFileResponse)
async def analyze_file(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file")
    name = file.filename or "upload.bin"
    ct = file.content_type or "application/octet-stream"

    def _run():
        return _service.analyze_file(auth.org_id, name, raw, ct)

    try:
        result = await run_in_threadpool(_run)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return AnalyzeFileResponse.model_validate(result)


@router.post("/add-text", response_model=CompanyDnaWire)
async def add_text(body: AddTextBody, auth: AuthContext = Depends(require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    return await run_in_threadpool(_service.add_text, auth.org_id, body.text, body.label)


@router.post("/add-url", response_model=CompanyDnaWire)
async def add_company_url(body: AddUrlBody, auth: AuthContext = Depends(require_manager())):
    """Scrape a public page and merge extracted copy into Company Information (same stack as intelligence WebScraper)."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    try:
        canonical = _normalize_company_dna_url(body.url)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e

    scraper = WebScraper()
    raw_text = await scraper.fetch_page(canonical)
    if not raw_text or not str(raw_text).strip():
        raise HTTPException(status_code=422, detail="Could not read any text from that page.")
    if str(raw_text).strip().startswith("Error:"):
        raise HTTPException(status_code=422, detail=str(raw_text).strip())

    try:
        return await run_in_threadpool(
            _service.merge_website_scrape, auth.org_id, canonical, raw_text
        )
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e


@router.delete("/sources/{source_id}", response_model=CompanyDnaWire)
async def remove_company_dna_source(
    source_id: str,
    auth: AuthContext = Depends(require_manager()),
):
    """Remove a saved website or document from the Company Information sources library."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    try:
        return await run_in_threadpool(_service.remove_source, auth.org_id, source_id)
    except ValueError as e:
        msg = str(e)
        status = 404 if "not found" in msg.lower() else 422
        raise HTTPException(status_code=status, detail=msg) from e


@router.get("/profile-strength/gaps", response_model=ProfileStrengthGapsResponse)
async def profile_strength_gaps(auth: AuthContext = Depends(require_manager())):
    """Structured breakdown of what is missing to reach 100% profile strength."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    wire = await run_in_threadpool(_service.get_or_create, auth.org_id)
    return compute_profile_strength_gaps(wire)


@router.post("/profile-strength/step", response_model=ProfileStrengthStepResponse)
async def profile_strength_step(
    body: ProfileStrengthStepRequest,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_manager()),
):
    """LLM-guided Q&A to fill Company Information gaps using existing profile context."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    wire = await run_in_threadpool(_service.get_or_create, auth.org_id)
    step_resp, patch = await run_profile_strength_step(wire, body)
    if patch is not None and patch.model_dump(exclude_none=True):
        wire = await run_in_threadpool(_service.patch, auth.org_id, patch)
        _schedule_new_hire_program_sync(background_tasks, auth.org_id, auth.user_id)
        gaps_after = compute_profile_strength_gaps(wire)
        return step_resp.model_copy(
            update={
                "company_dna": wire,
                "overall": gaps_after.overall,
                "remaining": gaps_after.remaining,
            }
        )
    return step_resp


@router.post("/onboarding-gap-fill/evaluate", response_model=OnboardingGapFillEvalResponse)
async def onboarding_gap_fill_evaluate(
    body: OnboardingGapFillEvalRequest,
    auth: AuthContext = Depends(require_manager()),
):
    """LLM scores gap-fill content for course-generation readiness (not character length)."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    wire = await run_in_threadpool(_service.get_or_create, auth.org_id)
    return await evaluate_onboarding_gap_fill(
        wire,
        field_id=body.field_id.strip(),
        field_label=body.field_label.strip(),
        submitted_content=body.submitted_content,
        previous_pct=body.previous_pct,
    )


@router.post("/library-hatch-wizard/step", response_model=LibraryHatchWizardStepResponse)
async def library_hatch_wizard_step(
    body: LibraryHatchWizardStepRequest,
    auth: AuthContext = Depends(require_manager()),
):
    """LLM-driven follow-up questions for library Hatch (uses partial Company Information + optional document text)."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    wire = await run_in_threadpool(_service.get_or_create, auth.org_id)
    return await run_library_hatch_wizard_step(wire, body)


@router.post(
    "/library-hatch-wizard/extract-document", response_model=LibraryHatchWizardExtractResponse
)
async def library_hatch_wizard_extract_document(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_manager()),
):
    """Extract plain text from an uploaded document for Hatch Q&A (same extractor as library course gen)."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(raw) > 6 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File is too large for this flow (max 6MB).")
    name = file.filename or "upload.bin"
    ct = file.content_type or "application/octet-stream"

    excerpt, truncated = await run_in_threadpool(extract_document_excerpt_bytes, name, raw, ct)
    excerpt = excerpt or ""
    return LibraryHatchWizardExtractResponse(
        excerpt=excerpt,
        char_count=len(excerpt),
        file_name=name,
        truncated=truncated,
    )


@router.get("/module-suggestions", response_model=List[ModuleSuggestion])
async def module_suggestions(auth: AuthContext = Depends(require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    raw = await run_in_threadpool(_service.module_suggestions, auth.org_id)
    return [ModuleSuggestion.model_validate(x) for x in raw]


@router.post(
    "/library-course-wizard/suggest-details",
    response_model=LibraryCourseSuggestDetailsResponse,
)
async def post_library_course_suggest_details(
    body: LibraryCourseSuggestDetailsRequest,
    auth: AuthContext = Depends(require_manager()),
):
    """LLM-fill goal / expected outcomes from course title + Company Information."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    wire = await run_in_threadpool(_service.get_or_create, auth.org_id)
    clean = sanitize_library_course_start_inputs(
        pasted_text=body.source_context or "",
        wizard_brief="",
    )
    cleaned = body.model_copy(update={"source_context": clean["pasted_text"]})
    try:
        return await suggest_course_details(wire, cleaned, organization_id=auth.org_id)
    except Exception as e:
        logger.exception("suggest-details failed")
        raise HTTPException(status_code=502, detail="Could not suggest course details.") from e


@router.post(
    "/library-course-wizard/improve-field",
    response_model=LibraryCourseImproveFieldResponse,
)
async def post_library_course_improve_field(
    body: LibraryCourseImproveFieldRequest,
    auth: AuthContext = Depends(require_manager()),
):
    """Improve goal / outcomes / notes grounded in Company Information + wizard context."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    wire = await run_in_threadpool(_service.get_or_create, auth.org_id)
    try:
        return await improve_wizard_field(wire, body)
    except Exception as e:
        logger.exception("improve-field failed")
        raise HTTPException(status_code=502, detail="Could not improve that field.") from e


@router.post(
    "/library-course-wizard/plan-outline",
    response_model=LibraryCoursePlanOutlineResponse,
)
async def post_library_course_plan_outline(
    body: LibraryCoursePlanOutlineRequest,
    auth: AuthContext = Depends(require_manager()),
):
    """Plan curriculum structure (modules/lessons) without generating lesson content."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    # Read-only DNA load — get_or_create can block on CRM backfill while Supabase is busy.
    wire = await run_in_threadpool(_service.get_wire_readonly, auth.org_id)
    clean = sanitize_library_course_start_inputs(
        pasted_text=body.pasted_text or "",
        wizard_brief=body.wizard_brief or "",
        user_course_title=(body.course_title or "").strip(),
        outcome=body.outcome or "",
        audience_type=(body.audience_type or "").strip(),
        team=(body.team or "").strip(),
        expectations=(body.expectations or "").strip(),
        extract_goals=[str(x) for x in (body.extract_goals or []) if str(x).strip()][:12],
        audience=[str(x) for x in (body.audience or []) if str(x).strip()][:4],
    )
    try:
        return await plan_library_course_outline(
            wire,
            pasted_text=clean["pasted_text"],
            wizard_brief=clean["wizard_brief"],
            extract_goals=clean["extract_goals"],
            audience=clean["audience"],
            outcome=clean["outcome"],
            format_pref=body.format or "mixed",
            difficulty=(body.difficulty or "standard").strip(),
            audience_type=clean["audience_type"],
            team=clean["team"],
            expectations=clean["expectations"],
            num_modules=body.num_modules,
            lessons_per_module=body.lessons_per_module,
            duration_per_lesson=body.duration_per_lesson,
            rag_session_id=(body.rag_session_id or "").strip() or None,
            course_title=clean["user_course_title"],
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.exception("plan-outline failed")
        raise HTTPException(
            status_code=502,
            detail="Could not plan the course structure. Try again in a moment.",
        ) from e


@router.post(
    "/library-course-wizard/preview-lessons",
    response_model=LibraryLessonPreviewResponse,
)
async def post_library_course_preview_lessons(
    body: LibraryLessonPreviewRequest,
    auth: AuthContext = Depends(require_manager()),
):
    """Per-lesson key points, situation and practice types for admin review before generation."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    clean = sanitize_library_course_start_inputs(
        pasted_text=body.pasted_text or "",
        wizard_brief=body.wizard_brief or "",
    )
    cleaned = body.model_copy(
        update={"pasted_text": clean["pasted_text"], "wizard_brief": clean["wizard_brief"]}
    )
    try:
        return await preview_library_lesson_plans(auth.org_id, cleaned)
    except Exception as e:
        logger.exception("preview-lessons failed")
        raise HTTPException(
            status_code=502,
            detail="Could not preview lesson plans. Try again in a moment.",
        ) from e


@router.post("/generate-library-course/start", response_model=LibraryCourseJobStartResponse)
async def start_generate_library_course(
    background_tasks: BackgroundTasks,
    pasted_text: str = Form(""),
    wizard_brief: str = Form(""),
    course_title: str = Form(""),
    extract_goals: str = Form("[]"),
    audience: str = Form("[]"),
    outcome: str = Form(""),
    format: str = Form("mixed"),
    library_audience: str = Form(""),
    audience_type: str = Form(""),
    team: str = Form(""),
    difficulty: str = Form("standard"),
    expectations: str = Form(""),
    num_modules: str = Form(""),
    lessons_per_module: str = Form(""),
    duration_per_lesson: str = Form(""),
    rag_session_id: str = Form(""),
    approved_outline: str = Form(""),
    file: Optional[UploadFile] = File(None),
    auth: AuthContext = Depends(require_manager()),
):
    """Queue outline + Hatch draft course creation (poll GET …/jobs/{job_id})."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    try:
        goals = json.loads(extract_goals or "[]")
    except json.JSONDecodeError:
        goals = []
    try:
        aud = json.loads(audience or "[]")
    except json.JSONDecodeError:
        aud = []
    if not isinstance(goals, list):
        goals = []
    if not isinstance(aud, list):
        aud = []
    goals_s = [str(x) for x in goals if str(x).strip()][:12]
    aud_s = [str(x) for x in aud if str(x).strip()][:4]

    clean = sanitize_library_course_start_inputs(
        pasted_text=pasted_text or "",
        wizard_brief=wizard_brief or "",
        user_course_title=(course_title or "").strip(),
        outcome=outcome or "",
        audience_type=(audience_type or "").strip(),
        team=(team or "").strip(),
        expectations=(expectations or "").strip(),
        extract_goals=goals_s,
        audience=aud_s,
    )
    pasted_text = clean["pasted_text"]
    wizard_brief = clean["wizard_brief"]
    course_title = clean["user_course_title"]
    outcome = clean["outcome"]
    audience_type = clean["audience_type"]
    team = clean["team"]
    expectations = clean["expectations"]
    goals_s = clean["extract_goals"]
    aud_s = clean["audience"]

    def _optional_int(raw: str) -> int | None:
        t = (raw or "").strip()
        if not t:
            return None
        try:
            return int(t)
        except ValueError:
            return None

    scope_modules = _optional_int(num_modules)
    scope_lessons = _optional_int(lessons_per_module)
    scope_duration = _optional_int(duration_per_lesson)

    raw_bytes: bytes | None = None
    fname: str | None = None
    ct: str | None = None
    if file is not None and file.filename:
        raw_bytes = await file.read()
        if raw_bytes and len(raw_bytes) > 6 * 1024 * 1024:
            raise HTTPException(
                status_code=413, detail="File is too large for this flow (max 6MB)."
            )
        fname = file.filename
        ct = file.content_type or "application/octet-stream"

    placeholder_title = resolve_user_course_title(
        user_course_title=course_title or "",
        creation_brief=wizard_brief or "",
    ) or title_from_wizard_brief(
        wizard_brief or "",
        fallback=(outcome or "").strip() or "Generating course…",
    )
    la_tag = (library_audience or "").strip()[:32] or None
    if la_tag:
        from app.features.company_dna.library_course_hatch_persist import (
            normalize_library_audience_tag,
        )

        la_tag = normalize_library_audience_tag(la_tag) or la_tag
    if not la_tag and aud_s:
        from app.features.company_dna.library_course_hatch_persist import (
            derive_library_audience_tag,
        )

        la_tag = derive_library_audience_tag(aud_s)

    approved_raw: dict | None = None
    if (approved_outline or "").strip():
        try:
            parsed_outline = json.loads(approved_outline)
            if isinstance(parsed_outline, dict):
                approved_raw = parsed_outline
        except json.JSONDecodeError:
            approved_raw = None

    started = create_library_course_job(
        auth.org_id,
        auth.user_id,
        placeholder_title=placeholder_title,
        library_audience=la_tag,
    )
    job_id = started["job_id"]
    background_tasks.add_task(
        run_library_course_job,
        job_id,
        auth.org_id,
        auth.user_id,
        pasted_text=pasted_text or "",
        wizard_brief=wizard_brief or "",
        user_course_title=(course_title or "").strip(),
        file_name=fname,
        file_bytes=raw_bytes,
        file_content_type=ct,
        extract_goals=goals_s,
        audience=aud_s,
        outcome=outcome or "",
        format_pref=format or "mixed",
        library_audience_override=(library_audience or "").strip() or None,
        audience_type=(audience_type or "").strip(),
        team=(team or "").strip(),
        difficulty=(difficulty or "standard").strip(),
        expectations=(expectations or "").strip(),
        num_modules=scope_modules,
        lessons_per_module=scope_lessons,
        duration_per_lesson=scope_duration,
        rag_session_id=(rag_session_id or "").strip() or None,
        approved_outline=approved_raw,
    )
    return LibraryCourseJobStartResponse(
        job_id=job_id,
        course_id=started["course_id"],
        reused_draft=bool(started.get("reused_draft")),
    )


@router.get("/generate-library-course/active-jobs")
def list_active_library_course_generation_jobs(
    auth: AuthContext = Depends(require_manager()),
):
    """In-progress library course jobs for Generating cards in the Library."""
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    return list_active_library_course_jobs(auth.org_id)


@router.get(
    "/generate-library-course/jobs/{job_id}",
    response_model=LibraryCourseJobStatusResponse,
)
def library_course_job_status(job_id: str, auth: AuthContext = Depends(require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    job = get_library_course_job(job_id, auth.org_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    raw_status = str(job.get("status") or "queued")
    if raw_status not in ("queued", "running", "complete", "failed"):
        raw_status = "failed" if job.get("error") else "queued"
    return LibraryCourseJobStatusResponse.model_validate(
        {
            "status": raw_status,
            "progress_pct": int(job.get("progress_pct") or 0),
            "current_step": int(job.get("current_step") or 0),
            "step_label": job.get("step_label"),
            "error": job.get("error"),
            "course_id": job.get("course_id"),
            "module_count": job.get("module_count"),
            "modules_with_lessons": job.get("modules_with_lessons"),
            "content_warning": job.get("content_warning"),
        }
    )


@router.post("/section/{section_key}", response_model=CompanyDnaWire)
async def update_section(
    section_key: str,
    body: SectionUpdateBody,
    auth: AuthContext = Depends(require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    try:
        return await run_in_threadpool(
            _service.update_section, auth.org_id, section_key, body.content
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/jobs/{job_id}")
async def regenerate_job_status(job_id: str, auth: AuthContext = Depends(require_manager())):
    job = _REGEN_JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if not auth.org_id or str(auth.org_id) != job.get("organization_id"):
        raise HTTPException(status_code=403, detail="Not allowed")
    return await run_in_threadpool(_service.tick_regenerate_job, job_id)
