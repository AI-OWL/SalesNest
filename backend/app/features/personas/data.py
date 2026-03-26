"""
Personas Data Layer (Database Operations using SQLAlchemy)
"""

from typing import Dict, List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.database import get_db_session
from app.models import Persona

from .dto import PersonaCreate, PersonaResponse, PersonaUpdate


class PersonaData:
    """Data access layer for personas using SQLAlchemy"""

    def __init__(self, use_admin: bool = False):
        """
        Initialize data layer.

        Args:
            use_admin: Legacy parameter, no longer used with SQLAlchemy
        """
        pass

    def _model_to_response(self, persona: Persona) -> PersonaResponse:
        """Convert SQLAlchemy model to response DTO"""
        return PersonaResponse(
            id=str(persona.id),
            name=persona.name,
            industry=persona.industry,
            disc_type=persona.disc_type,
            personality_type_16=getattr(persona, "personality_type_16", None),
            persona_cluster=getattr(persona, "persona_cluster", None),
            big5_traits=getattr(persona, "big5_traits", None),
            source_lead_id=(
                str(persona.source_lead_id)
                if hasattr(persona, "source_lead_id") and persona.source_lead_id
                else None
            ),
            gender=persona.gender,
            age_range=persona.age_range,
            tone=persona.tone,
            objection_patterns=persona.objection_patterns or [],
            background=persona.background,
            system_prompt=persona.system_prompt,
            is_active=persona.is_active,
            created_at=persona.created_at,
            updated_at=persona.updated_at,
            vad_valence=getattr(persona, "vad_valence", None),
            vad_arousal=getattr(persona, "vad_arousal", None),
            vad_dominance=getattr(persona, "vad_dominance", None),
            dominant_emotion=getattr(persona, "dominant_emotion", None),
            emotion_trajectory=getattr(persona, "emotion_trajectory", None),
        )

    async def get_all_personas(self, active_only: bool = True) -> List[PersonaResponse]:
        """Fetch all personas from database"""
        try:
            with get_db_session() as db:
                query = db.query(Persona)

                if active_only:
                    query = query.filter(Persona.is_active == True)

                personas = query.order_by(Persona.created_at.desc()).all()
                return [self._model_to_response(p) for p in personas]
        except Exception as e:
            print(f"Error fetching personas: {e}")
            return []

    async def get_persona_by_source_lead(self, lead_id: UUID) -> Optional[PersonaResponse]:
        """Latest active persona generated for this lead, if any."""
        try:
            with get_db_session() as db:
                persona = (
                    db.query(Persona)
                    .filter(
                        Persona.source_lead_id == lead_id,
                        Persona.is_active == True,  # noqa: E712
                    )
                    .order_by(Persona.updated_at.desc())
                    .first()
                )
                if persona:
                    return self._model_to_response(persona)
            return None
        except Exception as e:
            print(f"Error fetching persona by source lead: {e}")
            return None

    async def get_persona_by_id(self, persona_id: str) -> Optional[PersonaResponse]:
        """Fetch persona by ID from database"""
        try:
            with get_db_session() as db:
                persona = db.query(Persona).filter(Persona.id == persona_id).first()

                if persona:
                    return self._model_to_response(persona)
                return None
        except Exception as e:
            print(f"Error fetching persona {persona_id}: {e}")
            return None

    async def get_personas_by_disc_type(self, disc_type: str) -> List[PersonaResponse]:
        """Fetch personas by DISC type"""
        try:
            with get_db_session() as db:
                personas = (
                    db.query(Persona)
                    .filter(Persona.disc_type == disc_type, Persona.is_active == True)
                    .all()
                )

                return [self._model_to_response(p) for p in personas]
        except Exception as e:
            print(f"Error fetching personas by DISC type: {e}")
            return []

    async def get_personas_by_industry(self, industry: str) -> List[PersonaResponse]:
        """Fetch personas by industry (partial match)"""
        try:
            with get_db_session() as db:
                personas = (
                    db.query(Persona)
                    .filter(
                        Persona.industry.ilike(f"%{industry}%"),
                        Persona.is_active == True,
                    )
                    .all()
                )

                return [self._model_to_response(p) for p in personas]
        except Exception as e:
            print(f"Error fetching personas by industry: {e}")
            return []

    async def create_persona(self, persona: PersonaCreate) -> Optional[PersonaResponse]:
        """Insert new persona into database"""
        try:
            with get_db_session() as db:
                new_persona = Persona(
                    name=persona.name,
                    industry=persona.industry,
                    disc_type=persona.disc_type,
                    personality_type_16=getattr(persona, "personality_type_16", None),
                    persona_cluster=getattr(persona, "persona_cluster", None),
                    big5_traits=getattr(persona, "big5_traits", None),
                    source_lead_id=(
                        UUID(getattr(persona, "source_lead_id", None))
                        if hasattr(persona, "source_lead_id") and getattr(persona, "source_lead_id")
                        else None
                    ),
                    gender=persona.gender,
                    age_range=persona.age_range,
                    tone=persona.tone,
                    objection_patterns=persona.objection_patterns or [],
                    background=persona.background,
                    system_prompt=persona.system_prompt,
                    is_active=True,
                )
                db.add(new_persona)
                db.flush()  # Get the ID before commit

                return self._model_to_response(new_persona)
        except Exception as e:
            print(f"Error creating persona: {e}")
            import traceback

            traceback.print_exc()
            return None

    async def update_persona(
        self, persona_id: str, updates: PersonaUpdate
    ) -> Optional[PersonaResponse]:
        """Update existing persona"""
        try:
            with get_db_session() as db:
                persona = db.query(Persona).filter(Persona.id == persona_id).first()

                if not persona:
                    return None

                update_dict = updates.model_dump(exclude_unset=True)
                for key, value in update_dict.items():
                    setattr(persona, key, value)

                db.flush()
                return self._model_to_response(persona)
        except Exception as e:
            print(f"Error updating persona {persona_id}: {e}")
            return None

    async def delete_persona(self, persona_id: str) -> bool:
        """Delete persona from database (hard delete)"""
        try:
            with get_db_session() as db:
                persona = db.query(Persona).filter(Persona.id == persona_id).first()

                if persona:
                    db.delete(persona)
                    return True
                return False
        except Exception as e:
            print(f"Error deleting persona {persona_id}: {e}")
            return False

    async def deactivate_persona(self, persona_id: str) -> bool:
        """Soft delete - set is_active to False"""
        try:
            with get_db_session() as db:
                persona = db.query(Persona).filter(Persona.id == persona_id).first()

                if persona:
                    persona.is_active = False
                    return True
                return False
        except Exception as e:
            print(f"Error deactivating persona {persona_id}: {e}")
            return False
