"""
Hatch Placement Routes - Endpoints for placement assessment system.

Uses AuthContext for auth:
- Admin endpoints: require_admin()
- Rep endpoints: require_org()
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.features.auth import AuthContext, require_admin, require_org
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


# ------------------------------------------------------------------ #
#  CONFIG ENDPOINTS (Admin)
# ------------------------------------------------------------------ #


@router.get("/config", response_model=PlacementConfigResponse)
async def get_placement_config(
    auth: AuthContext = Depends(require_admin()),
):
    """Get placement config for the organization."""
    try:
        service = PlacementService()
        config = service.get_config(auth.org_id)
        if not config:
            raise HTTPException(status_code=404, detail="Placement config not found")
        return config
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/config", response_model=PlacementConfigResponse)
async def upsert_placement_config(
    payload: PlacementConfigUpdateRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Create or update placement config."""
    try:
        service = PlacementService()
        config = service.upsert_config(auth.org_id, payload.model_dump(exclude_none=True))
        return config
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/config/generate", response_model=PlacementConfigResponse)
async def generate_placement_content(
    auth: AuthContext = Depends(require_admin()),
):
    """AI-generate quiz questions and call scenarios for placement."""
    try:
        service = PlacementService()

        # Get config (must exist)
        config = service.get_config(auth.org_id)
        if not config:
            raise HTTPException(status_code=400, detail="Create placement config first")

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

            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == auth.org_id).first()
            company_context = {}
            if dna:
                company_context = {
                    "company_name": dna.company_name,
                    "industry": dna.industry,
                    "icp_description": dna.icp_description,
                }

        if not module_data:
            raise HTTPException(status_code=400, detail="No modules found for the course")

        generator = PlacementAIGenerator()
        questions, scenarios = await generator.generate_all(module_data, company_context)

        updated_config = service.set_generated_content(auth.org_id, questions, scenarios)
        return updated_config

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Placement content generation failed: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to generate placement content: {str(e)}"
        )


@router.post("/config/never-skip", response_model=PlacementConfigResponse)
async def set_never_skip_modules(
    payload: NeverSkipModulesRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Set modules that can never be skipped via placement."""
    try:
        service = PlacementService()
        config = service.set_never_skip_modules(auth.org_id, payload.module_ids)
        return config
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ------------------------------------------------------------------ #
#  ATTEMPT ENDPOINTS (Rep)
# ------------------------------------------------------------------ #


@router.get("/attempt", response_model=PlacementAttemptResponse)
async def get_placement_attempt(
    auth: AuthContext = Depends(require_org()),
):
    """Get the current placement attempt for the authenticated user."""
    try:
        service = PlacementService()
        attempt = service.get_attempt(str(auth.user_id))
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")
        return attempt
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/start", response_model=PlacementAttemptResponse)
async def start_placement(
    payload: StartPlacementRequest,
    auth: AuthContext = Depends(require_org()),
):
    """Start a placement assessment attempt."""
    try:
        service = PlacementService()
        attempt = service.start_attempt(payload.enrollment_id, str(auth.user_id))
        return attempt
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/quiz/submit", response_model=QuizSubmitResponse)
async def submit_quiz(
    payload: QuizSubmitRequest,
    auth: AuthContext = Depends(require_org()),
):
    """Submit quiz answers for scoring."""
    try:
        # Get the user's current attempt
        service = PlacementService()
        attempt = service.get_attempt(str(auth.user_id))
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        result = service.submit_quiz(str(attempt.id), payload.answers, str(auth.user_id))
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/call/{scenario_index}/start", response_model=CallStartResponse)
async def start_placement_call(
    scenario_index: int,
    auth: AuthContext = Depends(require_org()),
):
    """Start a placement call for a given scenario index."""
    try:
        service = PlacementService()
        attempt = service.get_attempt(str(auth.user_id))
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
                raise HTTPException(status_code=400, detail="No call scenarios configured")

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
            user_id=str(auth.user_id),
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
        raise HTTPException(status_code=500, detail=f"Failed to start placement call: {str(e)}")


@router.post("/call/{scenario_index}/complete", response_model=CallCompleteResponse)
async def complete_placement_call(
    scenario_index: int,
    payload: CallCompleteRequest,
    auth: AuthContext = Depends(require_org()),
):
    """Record the result of a completed placement call."""
    try:
        service = PlacementService()
        attempt = service.get_attempt(str(auth.user_id))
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
            module_data = [{"id": str(m.id), "title": m.title} for m in modules]

        # Score the call
        scorer = PlacementCallScorer()
        (
            overall_score,
            objectives_met,
            module_scores,
        ) = await scorer.score_placement_call(transcript_text, scenario, module_data)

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
            user_id=str(auth.user_id),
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
    auth: AuthContext = Depends(require_org()),
):
    """Finalize placement assessment: combine scores, determine module skips."""
    try:
        service = PlacementService()
        attempt = service.get_attempt(str(auth.user_id))
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        result = service.complete_placement(str(attempt.id), str(auth.user_id))
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/results", response_model=PlacementResultsResponse)
async def get_placement_results(
    auth: AuthContext = Depends(require_org()),
):
    """Get placement results for the authenticated user."""
    try:
        service = PlacementService()
        results = service.get_results(str(auth.user_id))
        if not results:
            raise HTTPException(status_code=404, detail="No placement results found")
        return results
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ------------------------------------------------------------------ #
#  ADMIN RESULTS ENDPOINT
# ------------------------------------------------------------------ #


@router.get("/admin/results", response_model=AdminPlacementResultsResponse)
async def get_admin_results(
    auth: AuthContext = Depends(require_admin()),
):
    """Get all placement results for the organization (admin only)."""
    try:
        service = PlacementService()
        return service.get_admin_results(auth.org_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
