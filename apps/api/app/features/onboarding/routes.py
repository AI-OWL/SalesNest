"""
Onboarding Routes - Thin HTTP handlers
"""

import logging
import traceback
from typing import Any, Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile

from app.database import get_db_session
from app.features.auth.dependencies import get_current_user
from app.features.hatch_admin.ai_company_analyzer import CompanyAnalyzer
from app.features.hatch_admin.doc_extract import (
    ALLOWED_CONTENT_TYPES,
    ALLOWED_EXTENSIONS,
    extract_text,
)
from app.features.hatch_ai.deep_enrichment import (
    OnboardingContext,
    deep_enrich_company,
    mark_dna_enrichment_pending,
    report_dna_enrichment_failure,
)
from app.features.hatch_ai.service import improve_text
from app.models.organizations import Organization

from .coach_hints import build_coach_hints
from .engine import OnboardingEngine
from .schemas import (
    AcknowledgeDnaReviewRequest,
    AcknowledgeDnaReviewResponse,
    CompleteIndividualOnboardingPayload,
    CompleteOnboardingPayload,
    CompleteTeamOnboardingPayload,
    ImproveDescriptionRequest,
    ImproveDescriptionResponse,
    IndividualOnboardingResponse,
    OnboardingAnalyzeSourcesRequest,
    OnboardingAnalyzeSourcesResponse,
    OnboardingCoachHintsRequest,
    OnboardingCoachHintsResponse,
    OnboardingExtractDocumentResponse,
    OnboardingPathSelection,
    OnboardingStatusResponse,
    OnboardingStepSuggestionsRequest,
    OnboardingStepSuggestionsResponse,
    SkipOnboardingResponse,
    TeamOnboardingDraftPayload,
    TeamOnboardingDraftResponse,
    TeamOnboardingResponse,
)
from .step_suggestions import build_step_suggestions

logger = logging.getLogger(__name__)
router = APIRouter()
engine = OnboardingEngine()


def _optional_website(raw: Optional[str]) -> Optional[str]:
    s = (raw or "").strip()
    return s or None


def _load_org_enrich_primitives_individual(
    organization_id: UUID, payload: CompleteIndividualOnboardingPayload
) -> Optional[dict[str, Optional[str]]]:
    """
    Read Organization while the session is open; return plain strings only.
    """
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            return None
        st: dict[str, Any] = dict(org.settings or {})
        company_name = (org.name or "Company").strip() or "Company"
        industry = (org.industry or "").strip() or (
            (payload.industries[0] if payload.industries else "") or ""
        )
        raw_site = st.get("company_website")
        site_from_settings = _optional_website(str(raw_site)) if raw_site else None
        site = _optional_website(payload.company_website) or site_from_settings
    return {
        "company_name": company_name,
        "industry": industry,
        "site": site,
    }


def _load_org_enrich_primitives_team(
    organization_id: UUID, payload: CompleteTeamOnboardingPayload
) -> Optional[dict[str, Optional[str]]]:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            return None
        st: dict[str, Any] = dict(org.settings or {})
        org_name = (org.name or payload.organization_name or "").strip() or (
            payload.organization_name or ""
        )
        org_industry = (org.industry or payload.industry or "").strip() or (payload.industry or "")
        raw = st.get("company_website")
        settings_company_website = _optional_website(str(raw)) if raw is not None else None
    return {
        "org_name": org_name,
        "org_industry": org_industry,
        "settings_company_website": settings_company_website,
    }


async def _deep_enrich_after_individual(
    organization_id: UUID,
    payload: CompleteIndividualOnboardingPayload,
    company_name: str,
    industry: str,
    site: Optional[str],
) -> None:
    """
    Starlette does not persist dna_enrichment status if this coroutine raises
    before deep_enrich_company runs, so we always record failure in settings.
    """
    try:
        await deep_enrich_company(
            organization_id,
            site,
            OnboardingContext(
                company_name=company_name,
                industry=industry,
                what_selling=payload.what_selling,
                who_you_sell_to=payload.who_you_sell_to,
            ),
        )
    except Exception as e:  # noqa: BLE001
        # deep_enrich_company also sets failed; this catches failures above/beside that path
        tb = traceback.format_exc()
        logger.exception(
            "background DNA enrichment crashed before completion org=%s",
            organization_id,
        )
        report_dna_enrichment_failure(
            organization_id,
            f"{type(e).__name__}: {e}\n{tb[:1500]}",
        )


async def _deep_enrich_after_team(
    organization_id: UUID,
    payload: CompleteTeamOnboardingPayload,
    org_name: str,
    org_industry: str,
    settings_company_website: Optional[str],
) -> None:
    try:
        site = _optional_website(payload.company_website) or settings_company_website
        await deep_enrich_company(
            organization_id,
            site,
            OnboardingContext(
                company_name=org_name,
                industry=org_industry,
                what_selling=payload.what_selling,
                who_you_sell_to="",
            ),
        )
    except Exception as e:  # noqa: BLE001
        tb = traceback.format_exc()
        logger.exception(
            "background DNA enrichment crashed before completion org=%s",
            organization_id,
        )
        report_dna_enrichment_failure(
            organization_id,
            f"{type(e).__name__}: {e}\n{tb[:1500]}",
        )


@router.get("/status", response_model=OnboardingStatusResponse)
def onboarding_status(user=Depends(get_current_user)):
    user_id = str(user.id)

    try:
        return engine.get_status(user_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post(
    "/coach-hints",
    response_model=OnboardingCoachHintsResponse,
)
def onboarding_coach_hints(body: OnboardingCoachHintsRequest):
    """
    Returns short coaching copy for the unified onboarding experience.
    Heuristic by default; optionally enriched with OpenAI when configured.

    Intentionally unauthenticated: the client may not have a JWT yet during
    anonymous onboarding, and the response is derived only from the request body.
    """
    return build_coach_hints(body.path, dict(body.payload or {}))


@router.post(
    "/step-suggestions",
    response_model=OnboardingStepSuggestionsResponse,
)
async def onboarding_step_suggestions(
    body: OnboardingStepSuggestionsRequest,
) -> OnboardingStepSuggestionsResponse:
    """
    Suggest answers for a team onboarding question using all prior answers + enrichment.
    Unauthenticated like coach-hints (pre-org creation).
    """
    result = await build_step_suggestions(
        body.step_key.strip(),
        body.question_key.strip(),
        dict(body.context or {}),
    )
    return OnboardingStepSuggestionsResponse(
        suggestions=result.get("suggestions") or [],
        hint=result.get("hint"),
    )


@router.post(
    "/analyze-sources",
    response_model=OnboardingAnalyzeSourcesResponse,
)
async def onboarding_analyze_sources(
    body: OnboardingAnalyzeSourcesRequest,
) -> OnboardingAnalyzeSourcesResponse:
    """
    Scrape website + extra URLs, merge uploaded document text, and infer company profile.
    Unauthenticated — used during onboarding before org/admin exists (same as step-suggestions).
    """
    try:
        analyzer = CompanyAnalyzer()
        extra = [u.strip() for u in (body.additional_urls or []) if (u or "").strip()][:6]
        result = await analyzer.analyze(
            company_name=body.company_name.strip(),
            website_url=body.website_url,
            product_description=body.product_description,
            value_proposition=body.value_proposition,
            document_text=body.document_text,
            additional_urls=extra or None,
        )
        return OnboardingAnalyzeSourcesResponse(**result)
    except ValueError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
    except Exception as e:
        logger.exception("onboarding analyze-sources failed")
        raise HTTPException(status_code=500, detail="Failed to analyze company sources") from e


@router.post(
    "/extract-document",
    response_model=OnboardingExtractDocumentResponse,
)
async def onboarding_extract_document(
    file: UploadFile = File(...),
) -> OnboardingExtractDocumentResponse:
    """Extract text from PDF/DOCX during onboarding (no admin org required). Max 10MB."""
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
        logger.error("Onboarding document extraction failed: %s", e)
        raise HTTPException(status_code=500, detail="Failed to extract text") from e

    if not text or not text.strip():
        raise HTTPException(
            status_code=422,
            detail="Could not extract text from this file. Try a different PDF or DOCX.",
        )

    text = text.strip()[:120_000]
    source_type = "pdf" if filename_lower.endswith(".pdf") else "docx"

    return OnboardingExtractDocumentResponse(
        text=text,
        char_count=len(text),
        source_type=source_type,
    )


@router.post(
    "/improve-description",
    response_model=ImproveDescriptionResponse,
)
async def improve_onboarding_description(
    body: ImproveDescriptionRequest,
) -> ImproveDescriptionResponse:
    """
    Same implementation as product & messaging "Improve with AI" (hatch_ai.service.improve_text
    → openai_chat_text, app.config settings.DEFAULT_CHAT_MODEL, shared system prompt). No auth: used before JWT exists.
    Stateless; no database access.
    """
    text = body.text.strip()
    company = body.company_name.strip()
    ind = body.industry.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required")

    # Context label matches product-context page: "Product & messaging — what we sell", plus org hints.
    context = "Product & messaging — what we sell. " f"Company: {company}. Industry: {ind}."

    try:
        raw = await improve_text(text, context)
    except ValueError as e:
        if "OPENAI_API_KEY" in str(e) or "not configured" in str(e).lower():
            raise HTTPException(
                status_code=503, detail="AI temporarily unavailable. Try again in a moment."
            ) from e
        raise HTTPException(status_code=500, detail="Couldn't improve — try again") from e
    except Exception:  # noqa: BLE001
        logger.exception("onboarding improve-description: OpenAI call failed")
        raise HTTPException(status_code=500, detail="Couldn't improve — try again") from None

    improved = (raw or "").strip()
    if not improved:
        raise HTTPException(status_code=500, detail="Couldn't improve — try again")
    return ImproveDescriptionResponse(improved=improved)


@router.post("/select-path")
def select_path(
    payload: OnboardingPathSelection,
    user=Depends(get_current_user),
):
    user_id = str(user.id)
    try:
        return engine.select_path(user_id, payload.path)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/complete-individual", response_model=IndividualOnboardingResponse)
def complete_individual(
    payload: CompleteIndividualOnboardingPayload,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    user_id = str(user.id)
    try:
        result = engine.complete_individual(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    oid = result.get("organization_id")
    if oid:
        try:
            org_uuid = UUID(oid)
            prims = _load_org_enrich_primitives_individual(org_uuid, payload)
            if not prims:
                logger.error("deep enrich: org %s not found for scheduling", org_uuid)
                report_dna_enrichment_failure(
                    org_uuid,
                    "Organization not found when scheduling DNA enrichment (race or data issue).",
                )
            else:
                mark_dna_enrichment_pending(org_uuid)
                background_tasks.add_task(
                    _deep_enrich_after_individual,
                    org_uuid,
                    payload,
                    prims["company_name"] or "Company",
                    prims["industry"] or "",
                    prims["site"],
                )
        except Exception as e:  # noqa: BLE001
            logger.warning("Failed to schedule deep DNA enrichment: %s", e)
    return result


@router.post("/team/draft", response_model=TeamOnboardingDraftResponse)
def save_team_onboarding_draft(
    payload: TeamOnboardingDraftPayload,
    user=Depends(get_current_user),
):
    """Persist Block 1/2 + enrichment on the profile before the org is created."""
    user_id = str(user.id)
    try:
        return engine.save_team_onboarding_draft(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/complete-team", response_model=TeamOnboardingResponse)
def complete_team(
    payload: CompleteTeamOnboardingPayload,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    user_id = str(user.id)
    try:
        result = engine.complete_team(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    oid = result.get("organization_id")
    if oid:
        try:
            org_uuid = UUID(oid)
            user_uuid = UUID(user_id)

            from hatch.new_hire_program import schedule_new_hire_program_sync

            # Scaffold Sales Ramp + queue lesson generation from bootstrap DNA immediately.
            schedule_new_hire_program_sync(background_tasks, org_uuid, user_uuid)

            prims = _load_org_enrich_primitives_team(org_uuid, payload)
            if not prims:
                logger.error("deep enrich: org %s not found for scheduling", org_uuid)
                report_dna_enrichment_failure(
                    org_uuid,
                    "Organization not found when scheduling DNA enrichment (race or data issue).",
                )
            else:
                mark_dna_enrichment_pending(org_uuid)
                background_tasks.add_task(
                    _deep_enrich_after_team,
                    org_uuid,
                    payload,
                    prims["org_name"] or payload.organization_name,
                    prims["org_industry"] or payload.industry,
                    prims["settings_company_website"],
                )
        except Exception as e:  # noqa: BLE001
            logger.warning("Failed to schedule post-onboarding DNA / Sales Ramp jobs: %s", e)
    return result


@router.post("/complete")
def complete_legacy(
    payload: CompleteOnboardingPayload,
    user=Depends(get_current_user),
):
    """Legacy onboarding completion endpoint. Kept for backward compatibility."""
    user_id = str(user.id)
    try:
        return engine.complete_legacy(user_id, payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/skip", response_model=SkipOnboardingResponse)
def skip_onboarding(user=Depends(get_current_user)):
    """Mark onboarding complete with defaults so the user can leave the flow."""
    user_id = str(user.id)
    try:
        return engine.skip_onboarding(user_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/acknowledge-dna-review", response_model=AcknowledgeDnaReviewResponse)
def acknowledge_dna_review(
    background_tasks: BackgroundTasks,
    body: Optional[AcknowledgeDnaReviewRequest] = None,
    user=Depends(get_current_user),
):
    """Step 9 — user confirmed Company DNA review; clears layout gate to step 10."""
    user_id = str(user.id)
    client_pct = body.dna_pct if body else None
    try:
        result = engine.acknowledge_dna_review(user_id, client_dna_pct=client_pct)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    oid = result.get("organization_id")
    if oid:
        try:
            from hatch.new_hire_program import schedule_new_hire_program_sync

            schedule_new_hire_program_sync(background_tasks, UUID(oid), UUID(user_id))
        except Exception as e:  # noqa: BLE001
            logger.warning("Failed to schedule Sales Ramp after DNA review: %s", e)
    return result


@router.post("/reset")
def reset_onboarding(user=Depends(get_current_user)):
    """Reset onboarding state for the current user (useful for testing)."""
    user_id = str(user.id)
    try:
        return engine.reset_onboarding(user_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
