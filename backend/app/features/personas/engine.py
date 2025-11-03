"""
Personas Business Logic
"""
from typing import List, Optional
from .dto import PersonaCreate, PersonaResponse
from .data import PersonaData


class PersonaEngine:
    """Business logic for persona operations"""

    def __init__(self):
        self.data = PersonaData()

    async def list_personas(self) -> List[PersonaResponse]:
        """Retrieve all personas"""
        # Implement business logic here
        return await self.data.get_all_personas()

    async def create_persona(self, persona: PersonaCreate) -> PersonaResponse:
        """Create a new persona with validation"""
        # Add business logic/validation here
        # Example: validate DISC type, generate defaults, etc.
        return await self.data.create_persona(persona)

    async def get_persona(self, persona_id: str) -> Optional[PersonaResponse]:
        """Get a specific persona"""
        return await self.data.get_persona_by_id(persona_id)

    async def delete_persona(self, persona_id: str) -> bool:
        """Delete a persona"""
        return await self.data.delete_persona(persona_id)
