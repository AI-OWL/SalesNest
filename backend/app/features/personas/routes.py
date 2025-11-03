"""
Personas API Routes
"""
from fastapi import APIRouter, HTTPException
from typing import List

from .dto import PersonaCreate, PersonaResponse
from .engine import PersonaEngine

router = APIRouter()
engine = PersonaEngine()


@router.get("/", response_model=List[PersonaResponse])
async def list_personas():
    """List all personas"""
    return await engine.list_personas()


@router.post("/", response_model=PersonaResponse)
async def create_persona(persona: PersonaCreate):
    """Create a new persona"""
    return await engine.create_persona(persona)


@router.get("/{persona_id}", response_model=PersonaResponse)
async def get_persona(persona_id: str):
    """Get a specific persona by ID"""
    persona = await engine.get_persona(persona_id)
    if not persona:
        raise HTTPException(status_code=404, detail="Persona not found")
    return persona


@router.delete("/{persona_id}")
async def delete_persona(persona_id: str):
    """Delete a persona"""
    success = await engine.delete_persona(persona_id)
    if not success:
        raise HTTPException(status_code=404, detail="Persona not found")
    return {"message": "Persona deleted successfully"}
