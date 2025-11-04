"""
Personas Business Logic
"""
from typing import List, Optional
from .dto import PersonaCreate, PersonaResponse, PersonaUpdate
from .data import PersonaData


class PersonaEngine:
    """Business logic for persona operations"""

    def __init__(self, use_admin: bool = False):
        self.data = PersonaData(use_admin=use_admin)

    async def list_personas(
        self,
        active_only: bool = True,
        disc_type: Optional[str] = None,
        industry: Optional[str] = None
    ) -> List[PersonaResponse]:
        """
        Retrieve personas with optional filters

        Args:
            active_only: Only return active personas
            disc_type: Filter by DISC type (D, I, S, C)
            industry: Filter by industry (partial match)
        """
        # Apply filters if provided
        if disc_type:
            return await self.data.get_personas_by_disc_type(disc_type.upper())

        if industry:
            return await self.data.get_personas_by_industry(industry)

        # Default: return all (optionally only active)
        return await self.data.get_all_personas(active_only=active_only)

    async def get_persona(self, persona_id: str) -> Optional[PersonaResponse]:
        """
        Get a specific persona by ID

        Args:
            persona_id: UUID of the persona
        """
        return await self.data.get_persona_by_id(persona_id)

    async def create_persona(self, persona: PersonaCreate) -> Optional[PersonaResponse]:
        """
        Create a new persona with validation

        Args:
            persona: PersonaCreate object
        """
        # Add business logic/validation here
        # For example: validate DISC type, generate defaults, etc.

        # Ensure DISC type is uppercase
        persona.disc_type = persona.disc_type.upper()

        # Validate DISC type
        if persona.disc_type not in ["D", "I", "S", "C"]:
            raise ValueError(f"Invalid DISC type: {persona.disc_type}")

        return await self.data.create_persona(persona)

    async def update_persona(
        self,
        persona_id: str,
        updates: PersonaUpdate
    ) -> Optional[PersonaResponse]:
        """
        Update an existing persona

        Args:
            persona_id: UUID of the persona
            updates: PersonaUpdate object with fields to update
        """
        # Validate DISC type if being updated
        if updates.disc_type:
            updates.disc_type = updates.disc_type.upper()
            if updates.disc_type not in ["D", "I", "S", "C"]:
                raise ValueError(f"Invalid DISC type: {updates.disc_type}")

        return await self.data.update_persona(persona_id, updates)

    async def delete_persona(self, persona_id: str, soft_delete: bool = True) -> bool:
        """
        Delete a persona (soft or hard delete)

        Args:
            persona_id: UUID of the persona
            soft_delete: If True, just deactivates. If False, hard deletes.
        """
        if soft_delete:
            return await self.data.deactivate_persona(persona_id)
        else:
            return await self.data.delete_persona(persona_id)

    async def get_random_persona(self, disc_type: Optional[str] = None) -> Optional[PersonaResponse]:
        """
        Get a random active persona, optionally filtered by DISC type

        Args:
            disc_type: Optional DISC type filter
        """
        import random

        personas = await self.list_personas(active_only=True, disc_type=disc_type)

        if not personas:
            return None

        return random.choice(personas)
