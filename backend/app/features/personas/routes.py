"""
Personas API Routes
"""

import asyncio
from typing import List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException, Query
from starlette.concurrency import run_in_threadpool

from app.features.auth.routes import get_current_user


def get_user_id(user) -> str:
    """Helper to extract user ID from user object"""
    return str(user.id)


from .dto import (
    PersonaCreate,
    PersonaResearchErrorResponse,
    PersonaResearchRequest,
    PersonaResearchResponse,
    PersonaResponse,
    PersonaUpdate,
)
from .engine import PersonaEngine

router = APIRouter()


def _list_personas_sync(
    active_only: bool,
    disc_type: Optional[str],
    persona_cluster: Optional[str],
    personality_type_16: Optional[str],
    industry: Optional[str],
) -> List[PersonaResponse]:
    """Run async PersonaEngine.list_personas in a fresh event loop (sync DB inside coroutine)."""

    async def _go() -> List[PersonaResponse]:
        engine = PersonaEngine()
        return await engine.list_personas(
            active_only=active_only,
            disc_type=disc_type,
            persona_cluster=persona_cluster,
            personality_type_16=personality_type_16,
            industry=industry,
        )

    return asyncio.run(_go())


@router.get("/", response_model=List[PersonaResponse])
async def list_personas(
    active_only: bool = Query(True, description="Only return active personas"),
    disc_type: Optional[str] = Query(None, description="Filter by DISC type (D, I, S, C)"),
    persona_cluster: Optional[str] = Query(
        None,
        description="Filter by persona cluster (e.g., Strategist, Explorer, Supporter, Doer, or any custom cluster)",
    ),
    personality_type_16: Optional[str] = Query(
        None, description="Filter by 16 personality type (e.g., ENTJ-A, INFP-T)"
    ),
    industry: Optional[str] = Query(None, description="Filter by industry"),
    user=Depends(get_current_user),
):
    """List all personas with optional filters"""
    return await run_in_threadpool(
        _list_personas_sync,
        active_only,
        disc_type,
        persona_cluster,
        personality_type_16,
        industry,
    )


@router.get("/random", response_model=PersonaResponse)
async def get_random_persona(
    disc_type: Optional[str] = Query(None, description="Filter by DISC type"),
    user=Depends(get_current_user),
):
    """Get a random active persona"""
    engine = PersonaEngine()
    persona = await engine.get_random_persona(disc_type=disc_type)

    if not persona:
        raise HTTPException(status_code=404, detail="No personas found")

    return persona


@router.get("/for-lead/{lead_id}", response_model=PersonaResponse)
async def get_persona_for_lead(
    lead_id: str,
    user=Depends(get_current_user),
):
    """
    Return an existing active persona generated for this lead (if any).
    Used by training prep to show OCEAN without re-running the LLM pipeline.
    """
    from uuid import UUID

    from app.features.intelligence.data import IntelligenceData

    user_uuid = UUID(str(get_user_id(user)))
    try:
        lead_uuid = UUID(lead_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid lead id")

    intel_data = IntelligenceData()
    lead = await intel_data.get_lead(lead_uuid)
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    if str(lead.user_id) != str(user_uuid):
        raise HTTPException(status_code=403, detail="Not authorized to access this lead")

    engine = PersonaEngine()
    persona = await engine.get_persona_for_lead(lead_id)
    if not persona:
        raise HTTPException(status_code=404, detail="No persona found for this lead")

    return persona


@router.get("/{persona_id}", response_model=PersonaResponse)
async def get_persona(
    persona_id: str,
    user=Depends(get_current_user),
):
    """Get a specific persona by ID"""
    engine = PersonaEngine()
    persona = await engine.get_persona(persona_id)

    if not persona:
        raise HTTPException(status_code=404, detail="Persona not found")

    return persona


@router.post("/", response_model=PersonaResponse)
async def create_persona(
    persona: PersonaCreate, user=Depends(get_current_user)  # Requires authentication
):
    """Create a new persona (admin only)"""
    engine = PersonaEngine(use_admin=True)

    try:
        created_persona = await engine.create_persona(persona)

        if not created_persona:
            raise HTTPException(status_code=400, detail="Failed to create persona")

        return created_persona
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/{persona_id}", response_model=PersonaResponse)
async def update_persona(
    persona_id: str,
    updates: PersonaUpdate,
    user=Depends(get_current_user),  # Requires authentication
):
    """Update an existing persona (admin only)"""
    engine = PersonaEngine(use_admin=True)

    try:
        updated_persona = await engine.update_persona(persona_id, updates)

        if not updated_persona:
            raise HTTPException(status_code=404, detail="Persona not found")

        return updated_persona
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/from-lead/{lead_id}", response_model=PersonaResponse)
async def generate_persona_from_lead(
    lead_id: str,
    use_scouting_report: bool = Query(True, description="Use scouting report data if available"),
    use_social_research: bool = Query(
        False, description="Aggregate social signals, fuse OCEAN, enrich persona + voice fields"
    ),
    llm_provider: str = Query("openai", description="LLM provider: 'openai' or 'gemini'"),
    user=Depends(get_current_user),  # Requires authentication
):
    """Generate a persona from a lead using LLM-based personality analysis"""
    from uuid import UUID

    from app.features.personas.persona_generator_service import PersonaGeneratorService

    try:
        lead_uuid = UUID(lead_id)
        user_uuid = UUID(str(get_user_id(user)))

        # Verify lead ownership
        from app.features.intelligence.data import IntelligenceData

        intel_data = IntelligenceData()
        lead = await intel_data.get_lead(lead_uuid)
        if not lead:
            raise HTTPException(status_code=404, detail="Lead not found")
        if str(lead.user_id) != str(user_uuid):
            raise HTTPException(status_code=403, detail="Not authorized to access this lead")

        # Generate persona
        service = PersonaGeneratorService(llm_provider=llm_provider)
        persona = await service.generate_persona_from_lead(
            lead_id=lead_uuid,
            user_id=user_uuid,
            use_scouting_report=use_scouting_report,
            use_social_research=use_social_research,
        )

        return persona
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate persona: {str(e)}")


@router.delete("/{persona_id}")
async def delete_persona(
    persona_id: str,
    hard_delete: bool = Query(
        False, description="If true, permanently deletes. Otherwise, deactivates."
    ),
    user=Depends(get_current_user),  # Requires authentication
):
    """Delete a persona (admin only)"""
    engine = PersonaEngine(use_admin=True)

    success = await engine.delete_persona(persona_id, soft_delete=not hard_delete)

    if not success:
        raise HTTPException(status_code=404, detail="Persona not found")

    return {"message": "Persona deleted successfully", "hard_delete": hard_delete}


"""
Frontend → POST /api/personas/research with {"name": "..."}
Backend → PersonaEngine.research_persona()
Engine → PerplexityProvider.research_person()
Provider → PersonaPromptGenerator.generate_research_prompt() ← Now using prompt generator!
Provider → Calls Perplexity API with the generated prompt
Response → Parsed and returned to frontend
"""


@router.post("/research")
async def research_persona(
    request: PersonaResearchRequest,
    user=Depends(get_current_user),  # Requires authentication
):
    """
    Research a person using Perplexity AI web scraping

    This endpoint uses Perplexity's research model to gather publicly available
    information about a person and return structured persona data.

    Returns:
        - 200 OK with PersonaResearchResponse on success
        - 200 OK with PersonaResearchErrorResponse if insufficient data or error occurs
    """
    engine = PersonaEngine()
    result = await engine.research_persona(request)

    # Return the result (either success or error response)
    # FastAPI will serialize the Pydantic model automatically
    return result
