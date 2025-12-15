"""
Personas API Routes
"""
from fastapi import APIRouter, HTTPException, Query, Depends
from typing import List, Optional, Union

from .dto import (
    PersonaCreate,
    PersonaResponse,
    PersonaUpdate,
    PersonaResearchRequest,
    PersonaResearchResponse,
    PersonaResearchErrorResponse
)
from .engine import PersonaEngine
from app.features.auth.routes import get_current_user

router = APIRouter()


@router.get("/", response_model=List[PersonaResponse])
async def list_personas(
    active_only: bool = Query(True, description="Only return active personas"),
    disc_type: Optional[str] = Query(None, description="Filter by DISC type (D, I, S, C)"),
    industry: Optional[str] = Query(None, description="Filter by industry"),
    user=Depends(get_current_user),
):
    """List all personas with optional filters"""
    engine = PersonaEngine()
    return await engine.list_personas(
        active_only=active_only,
        disc_type=disc_type,
        industry=industry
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
    persona: PersonaCreate,
    user=Depends(get_current_user)  # Requires authentication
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
    user=Depends(get_current_user)  # Requires authentication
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


@router.delete("/{persona_id}")
async def delete_persona(
    persona_id: str,
    hard_delete: bool = Query(False, description="If true, permanently deletes. Otherwise, deactivates."),
    user=Depends(get_current_user)  # Requires authentication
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
    user=Depends(get_current_user)  # Requires authentication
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
