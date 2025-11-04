"""
Personas Data Layer (Database Operations using Supabase)
"""
from typing import List, Optional
from uuid import UUID
from app.database import get_supabase, get_supabase_admin
from .dto import PersonaCreate, PersonaResponse, PersonaUpdate


class PersonaData:
    """Data access layer for personas"""

    def __init__(self, use_admin: bool = False):
        """
        Initialize with either user client (RLS) or admin client (bypass RLS)

        Args:
            use_admin: If True, uses admin client that bypasses RLS
        """
        self.db = get_supabase_admin() if use_admin else get_supabase()

    async def get_all_personas(self, active_only: bool = True) -> List[PersonaResponse]:
        """
        Fetch all personas from database

        Args:
            active_only: If True, only return active personas
        """
        try:
            query = self.db.table("personas").select("*")

            if active_only:
                query = query.eq("is_active", True)

            result = query.order("created_at", desc=True).execute()

            return [PersonaResponse(**persona) for persona in result.data]
        except Exception as e:
            print(f"Error fetching personas: {e}")
            return []

    async def get_persona_by_id(self, persona_id: str) -> Optional[PersonaResponse]:
        """
        Fetch persona by ID from database

        Args:
            persona_id: UUID of the persona
        """
        try:
            result = self.db.table("personas").select("*").eq("id", persona_id).single().execute()

            if result.data:
                return PersonaResponse(**result.data)
            return None
        except Exception as e:
            print(f"Error fetching persona {persona_id}: {e}")
            return None

    async def get_personas_by_disc_type(self, disc_type: str) -> List[PersonaResponse]:
        """
        Fetch personas by DISC type

        Args:
            disc_type: D, I, S, or C
        """
        try:
            result = self.db.table("personas").select("*").eq("disc_type", disc_type).eq("is_active", True).execute()

            return [PersonaResponse(**persona) for persona in result.data]
        except Exception as e:
            print(f"Error fetching personas by DISC type: {e}")
            return []

    async def get_personas_by_industry(self, industry: str) -> List[PersonaResponse]:
        """
        Fetch personas by industry

        Args:
            industry: Industry name
        """
        try:
            result = self.db.table("personas").select("*").ilike("industry", f"%{industry}%").eq("is_active", True).execute()

            return [PersonaResponse(**persona) for persona in result.data]
        except Exception as e:
            print(f"Error fetching personas by industry: {e}")
            return []

    async def create_persona(self, persona: PersonaCreate) -> Optional[PersonaResponse]:
        """
        Insert new persona into database

        Args:
            persona: PersonaCreate object with persona data
        """
        try:
            persona_dict = persona.model_dump()
            result = self.db.table("personas").insert(persona_dict).execute()

            if result.data:
                return PersonaResponse(**result.data[0])
            return None
        except Exception as e:
            print(f"Error creating persona: {e}")
            return None

    async def update_persona(self, persona_id: str, updates: PersonaUpdate) -> Optional[PersonaResponse]:
        """
        Update existing persona

        Args:
            persona_id: UUID of the persona
            updates: PersonaUpdate object with fields to update
        """
        try:
            update_dict = updates.model_dump(exclude_unset=True)

            if not update_dict:
                return await self.get_persona_by_id(persona_id)

            result = self.db.table("personas").update(update_dict).eq("id", persona_id).execute()

            if result.data:
                return PersonaResponse(**result.data[0])
            return None
        except Exception as e:
            print(f"Error updating persona {persona_id}: {e}")
            return None

    async def delete_persona(self, persona_id: str) -> bool:
        """
        Delete persona from database (hard delete)

        Args:
            persona_id: UUID of the persona
        """
        try:
            self.db.table("personas").delete().eq("id", persona_id).execute()
            return True
        except Exception as e:
            print(f"Error deleting persona {persona_id}: {e}")
            return False

    async def deactivate_persona(self, persona_id: str) -> bool:
        """
        Soft delete - set is_active to False

        Args:
            persona_id: UUID of the persona
        """
        try:
            self.db.table("personas").update({"is_active": False}).eq("id", persona_id).execute()
            return True
        except Exception as e:
            print(f"Error deactivating persona {persona_id}: {e}")
            return False
