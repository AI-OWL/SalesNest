"""
Persona Generator Service - End-to-end persona creation from leads

Orchestrates the full pipeline:
1. Analyze lead personality (Big 5) using LLM
2. Map Big 5 to 16 personality type
3. Generate persona attributes using LLM
4. Create persona in database
"""

import asyncio
import logging
from dataclasses import asdict
from typing import Dict, Optional
from uuid import UUID

from app.ai.persona_generator import PersonaGenerator
from app.ai.personality_analyzer import PersonalityAnalyzer
from app.config import settings
from app.features.intelligence.data import IntelligenceData
from app.utils.personality_mapper import (
    Big5Scores,
    get_persona_cluster,
    get_personality_description,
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
        use_social_research: bool = False,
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
                    scouting_report = {
                        "personality_profile": report_model.personality_profile or {},
                        "professional": report_model.professional_background or {},
                        "executive_summary": report_model.executive_summary,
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

        social_context_block = None
        emotion_profile = None
        gender_result = None
        emotion_row_id: Optional[UUID] = None

        if use_social_research:
            try:
                from app.database import get_db_session
                from app.models import PersonalityProfile
                from app.services.emotion.extractor import SocialEmotionExtractor
                from app.services.emotion.service import EmotionProfileService
                from app.services.gender.resolver import GenderResolver
                from app.services.personality.ocean_fuser import OCEANFuser
                from app.services.social.aggregator import SocialDataAggregator

                agg = SocialDataAggregator()
                try:
                    social_profile = await asyncio.wait_for(agg.aggregate(lead), timeout=30.0)
                except asyncio.TimeoutError:
                    logger.warning(
                        "persona_generator.social_aggregate_timeout", lead_id=str(lead_id)
                    )
                    social_profile = None
                if social_profile:
                    EmotionProfileService.save_snapshot(lead_id, social_profile.to_jsonable())
                    emotion_profile = await SocialEmotionExtractor().extract(social_profile)
                    emotion_row_id = EmotionProfileService.upsert_emotion_profile(
                        lead_id, emotion_profile
                    )
                    gender_result = GenderResolver().resolve(social_profile, lead)

                    engine_big5 = None
                    with get_db_session() as db:
                        pp = (
                            db.query(PersonalityProfile)
                            .filter(PersonalityProfile.lead_id == lead_id)
                            .first()
                        )
                        if pp and pp.openness is not None:
                            engine_big5 = {
                                "openness": float(pp.openness),
                                "conscientiousness": float(pp.conscientiousness or 50),
                                "extraversion": float(pp.extraversion or 50),
                                "agreeableness": float(pp.agreeableness or 50),
                                "neuroticism": float(pp.neuroticism or 50),
                            }

                    big5_dict = OCEANFuser().fuse(
                        analyzer_big5=dict(big5_dict),
                        engine_big5=engine_big5,
                        emotion=emotion_profile,
                        social=social_profile,
                    )
                    social_context_block = (
                        "--- Social & Emotional Context (from live social data) ---\n"
                        f"Dominant emotion: {emotion_profile.dominant_emotion}\n"
                        f"Emotional baseline: Valence={emotion_profile.valence:.2f}, "
                        f"Arousal={emotion_profile.arousal:.2f}, "
                        f"Dominance={emotion_profile.dominance:.2f}\n"
                        f"Key social signals: LinkedIn posts={len(social_profile.linkedin.recent_posts)}, "
                        f"tweets={len(social_profile.twitter.tweets)}, "
                        f"web snippets={len(social_profile.web.snippets)}\n"
                        f"Gender hint: {gender_result.gender} (source={gender_result.source})\n"
                        "Adjust tone, pacing, and emotional register of the persona accordingly."
                    )
            except Exception as e:
                logger.warning(
                    "persona_generator.social_enrichment_failed",
                    extra={"lead_id": str(lead_id), "error": str(e)},
                )

        # Step 4: Map Big 5 to 16 personality type
        logger.info(f"Mapping Big 5 to 16 personality type")
        big5_scores = Big5Scores(**big5_dict)
        personality_type_16 = map_big5_to_16_personalities(big5_scores)

        # Step 4.5: Map 16 personality type to persona cluster
        logger.info(f"Mapping to persona cluster")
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
            social_context_block=social_context_block,
        )

        # Step 6: Determine DISC type from 16 personality type (for backward compatibility)
        # Simple mapping: first letter E→I/I→D, but we'll use a more nuanced approach
        disc_type = self._map_16type_to_disc(personality_type_16)

        # Step 7: Build persona name
        personality_name = get_personality_type_name(personality_type_16)
        persona_name = (
            f"{lead.full_name or lead.first_name} - {personality_name} ({personality_type_16})"
        )

        # Step 8: Create persona
        persona_create = PersonaCreate(
            name=persona_name,
            industry=lead.company_name or "General",  # Use company as industry proxy
            disc_type=disc_type,
            background=persona_attrs.get("background", ""),
            tone=persona_attrs.get("tone", ""),
            objection_patterns=persona_attrs.get("objection_patterns", []),
            system_prompt=persona_attrs.get("system_prompt", ""),
        )

        created = await self.persona_data.create_persona(persona_create)
        if not created:
            raise ValueError("Failed to create persona")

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
                if emotion_profile:
                    if emotion_row_id:
                        persona_model.emotion_profile_id = emotion_row_id
                    persona_model.vad_valence = emotion_profile.valence
                    persona_model.vad_arousal = emotion_profile.arousal
                    persona_model.vad_dominance = emotion_profile.dominance
                    persona_model.dominant_emotion = emotion_profile.dominant_emotion
                    persona_model.emotion_trajectory = [
                        asdict(b) for b in emotion_profile.emotion_trajectory
                    ]
                if gender_result and gender_result.gender != "unknown":
                    persona_model.gender = (
                        "non-binary"
                        if gender_result.gender == "nonbinary"
                        else gender_result.gender
                    )
                db.commit()
                db.refresh(persona_model)

                try:
                    from hatch.notifications.rep_inbox import notify_rep_persona_ready

                    from app.models.profiles import Profile

                    rep = db.query(Profile).filter(Profile.id == user_id).first()
                    if rep:
                        scenario = lead.company_name or lead.full_name or persona_model.name
                        notify_rep_persona_ready(
                            db,
                            rep_profile=rep,
                            persona_id=str(persona_model.id),
                            persona_name=persona_model.name or "Practice persona",
                            scenario_label=scenario,
                        )
                except Exception:
                    logger.exception(
                        "Failed to push persona_ready notification persona=%s", persona_model.id
                    )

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
