"""
Hatch Placement Routes - Endpoints for placement assessment system.

Follows the thin-route pattern from hatch_admin/routes.py:
- Only uses Depends(get_current_user) for auth
- Instantiates PlacementService() with no args per handler
- Service manages its own DB sessions internally
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth.dependencies import get_current_user
from app.features.hatch_learning.call_integration import HatchCallIntegration

from .ai_generator import PlacementAIGenerator
from .schemas import (
    AdminPlacementResultsResponse,
    CallCompleteRequest,
    CallCompleteResponse,
    CallStartResponse,
    NeverSkipModulesRequest,
    PlacementAttemptResponse,
    PlacementCompleteResponse,
    PlacementConfigResponse,
    PlacementConfigUpdateRequest,
    PlacementResultsResponse,
    QuizSubmitRequest,
    QuizSubmitResponse,
    StartPlacementRequest,
)
from .scoring import PlacementCallScorer
from .service import PlacementService

logger = logging.getLogger(__name__)

router = APIRouter()


# --- Helpers ---


def _get_admin_org_id(user) -> UUID:
    """Extract org_id from authenticated admin user."""
    service = PlacementService()
    profile = service.require_admin(str(user.id))
    return profile.organization_id


def _get_user_profile(user):
    """Get user profile for rep endpoints."""
    service = PlacementService()
    return service.get_user_profile(str(user.id))


# ------------------------------------------------------------------ #
#  CONFIG ENDPOINTS (Admin)
# ------------------------------------------------------------------ #


@router.get("/config", response_model=PlacementConfigResponse)
async def get_placement_config(
    user=Depends(get_current_user),
):
    """Get placement config for the organization."""
    try:
        org_id = _get_admin_org_id(user)
        service = PlacementService()
        config = service.get_config(org_id)
        if not config:
            raise HTTPException(status_code=404, detail="Placement config not found")
        return config
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/config", response_model=PlacementConfigResponse)
async def upsert_placement_config(
    payload: PlacementConfigUpdateRequest,
    user=Depends(get_current_user),
):
    """Create or update placement config."""
    try:
        org_id = _get_admin_org_id(user)
        service = PlacementService()
        config = service.upsert_config(org_id, payload.model_dump(exclude_none=True))
        return config
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/config/generate", response_model=PlacementConfigResponse)
async def generate_placement_content(
    user=Depends(get_current_user),
):
    """AI-generate quiz questions and call scenarios for placement."""
    try:
        org_id = _get_admin_org_id(user)
        service = PlacementService()

        # Get config (must exist)
        config = service.get_config(org_id)
        if not config:
            raise HTTPException(
                status_code=400, detail="Create placement config first"
            )

        # Get modules and company context for AI generation
        from app.database import get_db_session
        from app.models.company_dna import CompanyDna
        from app.models.hatch_modules import HatchModule

        with get_db_session() as db:
            modules = (
                db.query(HatchModule)
                .filter(HatchModule.course_id == config.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )
            module_data = [
                {
                    "id": str(m.id),
                    "title": m.title,
                    "description": m.description or "",
                }
                for m in modules
            ]

            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == org_id)
                .first()
            )
            company_context = {}
            if dna:
                company_context = {
                    "company_name": dna.company_name,
                    "industry": dna.industry,
                    "icp_description": dna.icp_description,
                }

        if not module_data:
            raise HTTPException(
                status_code=400, detail="No modules found for the course"
            )

        generator = PlacementAIGenerator()
        questions, scenarios = await generator.generate_all(
            module_data, company_context
        )

        updated_config = service.set_generated_content(org_id, questions, scenarios)
        return updated_config

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Placement content generation failed: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to generate placement content: {str(e)}"
        )


@router.post("/config/never-skip", response_model=PlacementConfigResponse)
async def set_never_skip_modules(
    payload: NeverSkipModulesRequest,
    user=Depends(get_current_user),
):
    """Set modules that can never be skipped via placement."""
    try:
        org_id = _get_admin_org_id(user)
        service = PlacementService()
        config = service.set_never_skip_modules(org_id, payload.module_ids)
        return config
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ------------------------------------------------------------------ #
#  ATTEMPT ENDPOINTS (Rep)
# ------------------------------------------------------------------ #


@router.get("/attempt", response_model=PlacementAttemptResponse)
async def get_placement_attempt(
    user=Depends(get_current_user),
):
    """Get the current placement attempt for the authenticated user."""
    try:
        service = PlacementService()
        attempt = service.get_attempt(str(user.id))
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")
        return attempt
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/start", response_model=PlacementAttemptResponse)
async def start_placement(
    payload: StartPlacementRequest,
    user=Depends(get_current_user),
):
    """Start a placement assessment attempt."""
    try:
        service = PlacementService()
        attempt = service.start_attempt(payload.enrollment_id, str(user.id))
        return attempt
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/quiz/submit", response_model=QuizSubmitResponse)
async def submit_quiz(
    payload: QuizSubmitRequest,
    user=Depends(get_current_user),
):
    """Submit quiz answers for scoring."""
    try:
        # Get the user's current attempt
        service = PlacementService()
        attempt = service.get_attempt(str(user.id))
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        result = service.submit_quiz(str(attempt.id), payload.answers, str(user.id))
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/call/{scenario_index}/start", response_model=CallStartResponse)
async def start_placement_call(
    scenario_index: int,
    user=Depends(get_current_user),
):
    """Start a placement call for a given scenario index."""
    try:
        service = PlacementService()
        attempt = service.get_attempt(str(user.id))
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        # Get the scenario from config
        from app.database import get_db_session
        from app.models.hatch_enrollments import HatchEnrollment
        from app.models.hatch_placement_config import HatchPlacementConfig
        from app.models.personas import Persona

        with get_db_session() as db:
            enrollment = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.id == attempt.enrollment_id)
                .first()
            )
            config = (
                db.query(HatchPlacementConfig)
                .filter(
                    HatchPlacementConfig.organization_id == enrollment.organization_id,
                )
                .first()
            )

            if not config or not config.call_scenarios:
                raise HTTPException(
                    status_code=400, detail="No call scenarios configured"
                )

            if scenario_index < 0 or scenario_index >= len(config.call_scenarios):
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid scenario index. Must be 0-{len(config.call_scenarios) - 1}",
                )

            scenario = config.call_scenarios[scenario_index]

            # Get or create a persona for this scenario
            persona_cfg = scenario.get("persona_config", {})
            from app.models.company_dna import CompanyDna

            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == enrollment.organization_id)
                .first()
            )
            industry = dna.industry if dna else "General"

            persona_name = persona_cfg.get("name", "Prospect")
            default_prompt = (
                f"You are {persona_name}, a prospect in a sales call. "
                f"Role: {persona_cfg.get('role', 'decision maker')}. "
                f"Company: {persona_cfg.get('company', 'a mid-size company')}."
            )
            persona = Persona(
                name=f"Placement: {persona_name}",
                industry=industry,
                disc_type=persona_cfg.get("disc_type", "D"),
                system_prompt=persona_cfg.get("system_prompt", default_prompt),
                background=(
                    persona_cfg.get("background")
                    or (
                        f"Role: {persona_cfg.get('role', '')}. "
                        f"Company: {persona_cfg.get('company', '')}. "
                        f"{persona_cfg.get('personality', '')}"
                    )
                ),
                tone=persona_cfg.get("tone", "professional"),
                objection_patterns=persona_cfg.get("objection_patterns", []),
                is_active=False,
            )
            db.add(persona)
            db.flush()
            persona_id = persona.id

        # Create training session using the call integration bridge
        call_integration = HatchCallIntegration()
        training_session = call_integration.create_training_session(
            user_id=str(user.id),
            persona_id=persona_id,
        )

        ws_url = call_integration.get_ws_url()

        from .schemas import CallScenarioPersonaConfig, CallScenarioSchema

        return CallStartResponse(
            training_session_id=str(training_session.id),
            scenario=CallScenarioSchema(
                title=scenario["title"],
                description=scenario["description"],
                persona_config=CallScenarioPersonaConfig(**scenario["persona_config"]),
                objectives=scenario.get("objectives", []),
                module_ids=scenario.get("module_ids", []),
                competency=scenario.get("competency", "general"),
                duration_seconds=scenario.get("duration_seconds", 300),
            ),
            websocket_url=f"{ws_url}/ws/training/{training_session.id}",
        )

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to start placement call: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to start placement call: {str(e)}"
        )


@router.post("/call/{scenario_index}/complete", response_model=CallCompleteResponse)
async def complete_placement_call(
    scenario_index: int,
    payload: CallCompleteRequest,
    user=Depends(get_current_user),
):
    """Record the result of a completed placement call."""
    try:
        service = PlacementService()
        attempt = service.get_attempt(str(user.id))
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        # Get transcript and score the call
        from app.database import get_db_session
        from app.models.hatch_enrollments import HatchEnrollment
        from app.models.hatch_modules import HatchModule
        from app.models.hatch_placement_config import HatchPlacementConfig
        from app.models.session_transcripts import SessionTranscript

        with get_db_session() as db:
            # Get transcript
            transcript_record = (
                db.query(SessionTranscript)
                .filter(
                    SessionTranscript.session_id == payload.training_session_id,
                )
                .first()
            )
            transcript_text = ""
            if transcript_record and transcript_record.content:
                if isinstance(transcript_record.content, list):
                    transcript_text = "\n".join(
                        f"{entry.get('role', 'unknown')}: {entry.get('content', '')}"
                        for entry in transcript_record.content
                    )
                elif isinstance(transcript_record.content, str):
                    transcript_text = transcript_record.content

            # Get scenario and modules
            enrollment = (
                db.query(HatchEnrollment)
                .filter(HatchEnrollment.id == attempt.enrollment_id)
                .first()
            )
            config = (
                db.query(HatchPlacementConfig)
                .filter(
                    HatchPlacementConfig.organization_id == enrollment.organization_id,
                )
                .first()
            )
            scenario = config.call_scenarios[scenario_index]

            modules = (
                db.query(HatchModule)
                .filter(HatchModule.course_id == enrollment.course_id)
                .order_by(HatchModule.order_index)
                .all()
            )
            module_data = [
                {"id": str(m.id), "title": m.title} for m in modules
            ]

        # Score the call
        scorer = PlacementCallScorer()
        overall_score, objectives_met, module_scores = (
            await scorer.score_placement_call(transcript_text, scenario, module_data)
        )

        # Mark the training session as completed
        call_integration = HatchCallIntegration()
        call_integration.complete_training_session(
            session_id=payload.training_session_id,
        )

        # Record result
        result = service.record_call_result(
            attempt_id=str(attempt.id),
            scenario_index=scenario_index,
            training_session_id=payload.training_session_id,
            score=overall_score,
            objectives_met=objectives_met,
            module_scores=module_scores,
            user_id=str(user.id),
        )

        return CallCompleteResponse(**result)

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to complete placement call: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to complete placement call: {str(e)}",
        )


@router.post("/complete", response_model=PlacementCompleteResponse)
async def complete_placement(
    user=Depends(get_current_user),
):
    """Finalize placement assessment: combine scores, determine module skips."""
    try:
        service = PlacementService()
        attempt = service.get_attempt(str(user.id))
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        result = service.complete_placement(str(attempt.id), str(user.id))
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/results", response_model=PlacementResultsResponse)
async def get_placement_results(
    user=Depends(get_current_user),
):
    """Get placement results for the authenticated user."""
    try:
        service = PlacementService()
        results = service.get_results(str(user.id))
        if not results:
            raise HTTPException(
                status_code=404, detail="No placement results found"
            )
        return results
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ------------------------------------------------------------------ #
#  ADMIN RESULTS ENDPOINT
# ------------------------------------------------------------------ #


@router.get("/admin/results", response_model=AdminPlacementResultsResponse)
async def get_admin_results(
    user=Depends(get_current_user),
):
    """Get all placement results for the organization (admin only)."""
    try:
        org_id = _get_admin_org_id(user)
        service = PlacementService()
        return service.get_admin_results(org_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
