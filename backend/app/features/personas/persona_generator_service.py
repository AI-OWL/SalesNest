"""
Persona Generator Service - End-to-end persona creation from leads

Orchestrates the full pipeline:
1. Analyze lead personality (Big 5) using LLM
2. Map Big 5 to 16 personality type
3. Generate persona attributes using LLM
4. Create persona in database
"""

import logging
from uuid import UUID

from app.ai.persona_generator import PersonaGenerator
from app.ai.personality_analyzer import PersonalityAnalyzer
from app.features.intelligence.data import IntelligenceData
from app.utils.personality_mapper import (
    Big5Scores,
    get_persona_cluster,
    get_personality_type_name,
    map_big5_to_16_personalities,
)

from .data import PersonaData
from .dto import PersonaCreate, PersonaResponse

logger = logging.getLogger(__name__)


class PersonaGeneratorService:
    """
    Service for generating personas from leads using LLM-based personality analysis.
    """

    def __init__(self, llm_provider: str = "openai"):
        """
        Initialize service.

        Args:
            llm_provider: "openai" or "gemini"
        """
        self.llm_provider = llm_provider
        self.personality_analyzer = PersonalityAnalyzer(provider=llm_provider)
        self.persona_generator = PersonaGenerator(provider=llm_provider)
        self.intelligence_data = IntelligenceData()
        self.persona_data = PersonaData(use_admin=True)

    async def generate_persona_from_lead(
        self,
        lead_id: UUID,
        user_id: UUID,
        use_scouting_report: bool = True,
    ) -> PersonaResponse:
        """
        Generate a persona from a lead.

        Pipeline:
        1. Fetch lead data and optional scouting report
        2. Analyze personality (Big 5) using LLM
        3. Map Big 5 to 16 personality type
        4. Generate persona attributes (background, tone, objections, system prompt)
        5. Create persona in database

        Args:
            lead_id: ID of the lead to generate persona from
            user_id: ID of the user creating the persona
            use_scouting_report: Whether to use scouting report data if available

        Returns:
            Created PersonaResponse
        """
        # Step 0: Return existing persona for this lead if any (fast path, under 1s)
        existing = await self.persona_data.get_persona_by_source_lead_id(lead_id)
        if existing:
            logger.info(f"Returning cached persona for lead {lead_id}")
            return existing

        # Step 1: Fetch lead data
        lead = await self.intelligence_data.get_lead(lead_id)
        if not lead:
            raise ValueError(f"Lead {lead_id} not found")

        # Step 2: Fetch scouting report if available
        scouting_report = None
        if use_scouting_report:
            from app.database import get_db_session
            from app.models import ScoutingReport

            with get_db_session() as db:
                report_model = (
                    db.query(ScoutingReport).filter(ScoutingReport.lead_id == lead_id).first()
                )
                if report_model:
                    # Get executive summary from report data if available
                    executive_summary = None
                    try:
                        # Executive summary might be in the report data JSON
                        report_data = getattr(report_model, "report_data", {}) or {}
                        if isinstance(report_data, dict):
                            executive_summary = report_data.get("executive_summary")
                    except Exception:
                        pass

                    scouting_report = {
                        "personality_profile": report_model.personality_profile or {},
                        "professional": report_model.professional_background or {},
                        "executive_summary": executive_summary,
                    }

        # Step 3: Analyze personality (Big 5)
        logger.info(f"Analyzing personality for lead {lead_id}")
        lead_dict = {
            "full_name": lead.full_name or f"{lead.first_name} {lead.last_name}".strip(),
            "job_title": lead.job_title,
            "company_name": lead.company_name,
            "linkedin_url": lead.linkedin_url,
        }

        personality_result = await self.personality_analyzer.analyze_lead(
            lead_dict, scouting_report
        )

        big5_dict = {
            "openness": personality_result.big5.openness,
            "conscientiousness": personality_result.big5.conscientiousness,
            "extraversion": personality_result.big5.extraversion,
            "agreeableness": personality_result.big5.agreeableness,
            "neuroticism": personality_result.big5.neuroticism,
        }

        # Step 4: Map Big 5 to 16 personality type
        logger.info("Mapping Big 5 to 16 personality type")
        big5_scores = Big5Scores(**big5_dict)
        personality_type_16 = map_big5_to_16_personalities(big5_scores)

        # Step 4.5: Map 16 personality type to persona cluster
        logger.info("Mapping to persona cluster")
        persona_cluster = get_persona_cluster(personality_type_16)

        # Step 4b: Get persona cluster
        persona_cluster = get_persona_cluster(personality_type_16)
        logger.info(f"Persona cluster: {persona_cluster}")

        # Step 5: Generate persona attributes using LLM
        logger.info(f"Generating persona attributes for {personality_type_16}")
        persona_attrs = await self.persona_generator.generate_persona_attributes(
            lead_dict,
            personality_type_16,
            big5_dict,
            scouting_report,
        )

        # Step 6: Determine DISC type from 16 personality type (for backward compatibility)
        # Simple mapping: first letter E→I/I→D, but we'll use a more nuanced approach
        disc_type = self._map_16type_to_disc(personality_type_16)

        # Step 7: Build persona name
        personality_name = get_personality_type_name(personality_type_16)
        persona_name = (
            f"{lead.full_name or lead.first_name} - {personality_name} ({personality_type_16})"
        )

        # Step 8: Build a robust system prompt (never blank — Pydantic requires min_length=1)
        raw_system_prompt = persona_attrs.get("system_prompt") or ""
        if not raw_system_prompt.strip():
            lead_name = lead.full_name or f"{lead.first_name or ''} {lead.last_name or ''}".strip() or "the prospect"
            raw_system_prompt = (
                f"You are {lead_name}, a {lead.job_title or 'professional'} at "
                f"{lead.company_name or 'a company'}. "
                f"Your personality type is {personality_type_16} ({persona_cluster}). "
                "Engage realistically in a sales conversation. Raise natural objections that "
                "match your personality and position. Be conversational but challenging."
            )
            logger.warning(
                f"LLM returned empty system_prompt for {lead_name}; using fallback."
            )

        # Ensure objection_patterns is always a list
        raw_objections = persona_attrs.get("objection_patterns", [])
        if not isinstance(raw_objections, list):
            raw_objections = []

        # Step 8: Create persona
        try:
            persona_create = PersonaCreate(
                name=persona_name,
                industry=lead.company_name or "General",
                disc_type=disc_type,
                background=persona_attrs.get("background") or "",
                tone=persona_attrs.get("tone") or "",
                objection_patterns=raw_objections,
                system_prompt=raw_system_prompt.strip(),
            )
        except Exception as validation_err:
            logger.error(f"PersonaCreate validation failed: {validation_err}")
            raise ValueError(f"Persona validation error: {validation_err}") from validation_err

        created = await self.persona_data.create_persona(persona_create)
        if not created:
            raise ValueError("Failed to persist persona — check database connection and Supabase admin key")

        # Step 9: Update persona with Big 5 and 16 personality type
        # We need to update the database directly since PersonaUpdate might not include these fields yet
        from app.database import get_db_session
        from app.models import Persona

        with get_db_session() as db:
            persona_model = db.query(Persona).filter(Persona.id == created.id).first()
            if persona_model:
                persona_model.personality_type_16 = personality_type_16
                persona_model.persona_cluster = persona_cluster
                persona_model.big5_traits = big5_dict
                persona_model.source_lead_id = lead_id
                db.commit()
                db.refresh(persona_model)

                # Return updated response
                from .data import PersonaData

                data_layer = PersonaData(use_admin=True)
                return data_layer._model_to_response(persona_model)

        return created

    def _map_16type_to_disc(self, personality_type_16: str) -> str:
        """
        Map 16 personality type to DISC type for backward compatibility.

        Simple heuristic mapping:
        - E types → I (Influential) or D (Dominant) depending on T/F
        - I types → S (Steady) or C (Conscientious) depending on T/F
        """
        base_type = personality_type_16.split("-")[0]

        # E types
        if base_type.startswith("E"):
            # ENTJ, ESTJ, ENFJ, ESFJ → Dominant (D)
            if base_type[2] == "T" or base_type in ["ENTJ", "ESTJ", "ENFJ", "ESFJ"]:
                return "D"
            # ENFP, ESFP, ENTP, ESTP → Influential (I)
            else:
                return "I"
        # I types
        else:
            # INTJ, ISTJ, INTP, ISTP → Conscientious (C)
            if base_type[2] == "T" or base_type in ["INTJ", "ISTJ", "INTP", "ISTP"]:
                return "C"
            # INFJ, ISFJ, INFP, ISFP → Steady (S)
            else:
                return "S"
