"""
Personas Business Logic
"""

from typing import List, Optional, Union

import httpx

from app.ai.perplexity_provider import PerplexityProvider

from .data import PersonaData
from .dto import (
    PersonaCreate,
    PersonaResearchErrorResponse,
    PersonaResearchRequest,
    PersonaResearchResponse,
    PersonaResponse,
    PersonaUpdate,
)


class PersonaEngine:
    """Business logic for persona operations"""

    def __init__(self, use_admin: bool = False):
        self.data = PersonaData(use_admin=use_admin)

    async def list_personas(
        self,
        active_only: bool = True,
        disc_type: Optional[str] = None,
        persona_cluster: Optional[str] = None,
        personality_type_16: Optional[str] = None,
        industry: Optional[str] = None,
    ) -> List[PersonaResponse]:
        """
        Retrieve personas with optional filters

        Args:
            active_only: Only return active personas
            disc_type: Filter by DISC type (D, I, S, C)
            persona_cluster: Filter by persona cluster (any string value)
            personality_type_16: Filter by 16 personality type (e.g., ENTJ-A, INFP-T)
            industry: Filter by industry (partial match)
        """
        # Apply filters if provided
        if disc_type:
            return await self.data.get_personas_by_disc_type(disc_type.upper())

        if persona_cluster:
            return await self.data.get_personas_by_cluster(persona_cluster)

        if personality_type_16:
            return await self.data.get_personas_by_personality_type(personality_type_16)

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

    async def get_persona_for_lead(self, lead_id: str) -> Optional[PersonaResponse]:
        """Return the active persona linked to this lead, if one exists."""
        from uuid import UUID

        try:
            lid = UUID(lead_id)
        except ValueError:
            return None
        return await self.data.get_persona_by_source_lead(lid)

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
        self, persona_id: str, updates: PersonaUpdate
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

    async def get_random_persona(
        self, disc_type: Optional[str] = None
    ) -> Optional[PersonaResponse]:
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

    async def research_persona(
        self, request: PersonaResearchRequest
    ) -> Union[PersonaResearchResponse, PersonaResearchErrorResponse]:
        """
        Research a person using Perplexity AI and return structured persona data

        Args:
            request: PersonaResearchRequest with the person's name

        Returns:
            PersonaResearchResponse with persona data, or PersonaResearchErrorResponse if insufficient data
        """
        try:
            # Initialize Perplexity provider
            provider = PerplexityProvider()

            # Call Perplexity API
            response = await provider.research_person(request.name)

            # Extract and parse JSON from response
            persona_data = provider.extract_persona_json(response)

            if not persona_data:
                return PersonaResearchErrorResponse(
                    error="PARSE_ERROR",
                    message="Failed to parse response from Perplexity API",
                )

            # Check if response indicates insufficient data
            if "error" in persona_data and persona_data["error"] == "INSUFFICIENT_PUBLIC_DATA":
                return PersonaResearchErrorResponse(
                    error="INSUFFICIENT_PUBLIC_DATA",
                    message=persona_data.get(
                        "message",
                        "Could not build a reliable persona for this name from public web sources.",
                    ),
                )

            # Validate and return the research response
            try:
                return PersonaResearchResponse(**persona_data)
            except Exception as e:
                return PersonaResearchErrorResponse(
                    error="VALIDATION_ERROR",
                    message=f"Response did not match expected schema: {str(e)}",
                )

        except httpx.HTTPStatusError as e:
            return PersonaResearchErrorResponse(
                error="API_ERROR",
                message=f"Perplexity API error: {e.response.status_code} - {e.response.text}",
            )
        except ValueError as e:
            return PersonaResearchErrorResponse(error="CONFIGURATION_ERROR", message=str(e))
        except Exception as e:
            return PersonaResearchErrorResponse(
                error="UNKNOWN_ERROR", message=f"An unexpected error occurred: {str(e)}"
            )
