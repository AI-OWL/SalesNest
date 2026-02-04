"""
Hatch Learning Call Integration - Bridge to voice training sessions

Creates TrainingSession entries for Hatch calls and enriches personas
with Company DNA data for realistic practice scenarios.
"""

import logging
from dataclasses import dataclass
from typing import Optional
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig
from app.models.personas import Persona
from app.models.training_sessions import TrainingSession

logger = logging.getLogger(__name__)


@dataclass
class EnrichedPersona:
    """Persona data enriched with Company DNA context."""

    name: str
    role: str
    disc_type: str
    industry: str
    background: str
    objection_patterns: list[str]


@dataclass
class HatchSessionResult:
    """Result data from a completed Hatch training session."""

    session_id: str
    score: float
    passed: bool
    duration_seconds: int
    objectives_met: dict


class HatchCallIntegration:
    """Bridge between Hatch learning calls and the voice training system."""

    def create_hatch_training_session(
        self,
        user_id: str,
        organization_id: UUID,
        call_config: dict,
        call_type: str,
        module_id: UUID,
        block_id: Optional[UUID] = None,
    ) -> dict:
        """
        Create a TrainingSession for a Hatch call with enriched persona.

        Args:
            user_id: The user performing the call
            organization_id: The organization for Company DNA lookup
            call_config: Call configuration from module/block (objectives, persona_config, scenario)
            call_type: Either "inline" or "milestone"
            module_id: The module this call belongs to
            block_id: The block ID for inline calls

        Returns:
            Dict with session_id, ws_url, and persona_name
        """
        with get_db_session() as db:
            # Build enriched persona from call config + Company DNA
            enriched = self._build_enriched_persona(db, organization_id, call_config)

            # Create an ephemeral Persona record for this hatch call
            persona = Persona(
                name=enriched.name,
                industry=enriched.industry,
                disc_type=enriched.disc_type,
                background=enriched.background,
                objection_patterns=enriched.objection_patterns,
                system_prompt=self._build_persona_system_prompt(enriched, call_config),
            )
            db.add(persona)
            db.flush()

            # Create training session (use "voice" type, store hatch info in metadata)
            session = TrainingSession(
                user_id=user_id,
                persona_id=persona.id,
                session_type="voice",
                status="in_progress",
                metadata={
                    "is_hatch_call": True,
                    "hatch_call_type": call_type,
                    "module_id": str(module_id),
                    "block_id": str(block_id) if block_id else None,
                    "objectives": call_config.get("objectives", []),
                    "persona": {
                        "name": enriched.name,
                        "role": enriched.role,
                        "disc_type": enriched.disc_type,
                        "industry": enriched.industry,
                        "background": enriched.background,
                        "objection_patterns": enriched.objection_patterns,
                    },
                    "scenario": call_config.get("scenario", ""),
                },
            )
            db.add(session)
            db.flush()

            # Build WebSocket URL
            base_url = self.get_ws_url()
            ws_url = f"{base_url}/api/training/voice/{session.id}"

            logger.info(
                f"Created hatch training session {session.id} for {call_type} call"
            )

            return {
                "session_id": str(session.id),
                "ws_url": ws_url,
                "persona_name": persona.name,
            }

    def _build_enriched_persona(
        self,
        db,
        organization_id: UUID,
        call_config: dict,
    ) -> EnrichedPersona:
        """
        Build persona from call config enriched with Company DNA.

        Combines the inline persona_config from the course content with
        organization-specific context like common objections and ICP data.
        """
        persona_config = call_config.get("persona_config", {})

        # Fetch Company DNA for enrichment
        dna = (
            db.query(CompanyDna)
            .filter(CompanyDna.organization_id == organization_id)
            .first()
        )

        config = (
            db.query(HatchConfig)
            .filter(HatchConfig.organization_id == organization_id)
            .first()
        )

        # Extract objections - prefer from DNA, fall back to config, then call_config
        # DNA objections are dicts with 'objection' key, need to extract strings
        objections: list[str] = []
        if dna and dna.ai_generated_objections:
            objections = [
                obj.get("objection", "") if isinstance(obj, dict) else str(obj)
                for obj in dna.ai_generated_objections[:5]
            ]
        elif config and config.common_objections:
            objections = config.common_objections[:5]
        elif persona_config.get("objection_patterns"):
            # persona_config may have objection_patterns as strings already
            raw = persona_config.get("objection_patterns", [])[:5]
            objections = [
                obj.get("objection", "") if isinstance(obj, dict) else str(obj)
                for obj in raw
            ]
        else:
            objections = [
                "Price too high for current budget",
                "Need to evaluate other options",
                "Timeline doesn't work for us",
                "Not a priority right now",
                "Need to get approval from leadership",
            ]

        # Build scenario context with product info
        scenario = call_config.get("scenario", "")
        if config:
            if config.product_description:
                scenario += f"\n\nProduct: {config.product_description}"
            if config.core_value_proposition:
                scenario += f"\nValue Prop: {config.core_value_proposition}"

        # Determine industry - from DNA or persona_config
        industry = persona_config.get("industry", "")
        if not industry and dna:
            industry = dna.industry or ""

        return EnrichedPersona(
            name=persona_config.get("name", "Alex Thompson"),
            role=persona_config.get("role", "Decision Maker"),
            disc_type=persona_config.get("disc_type", "D"),
            industry=industry,
            background=scenario,
            objection_patterns=objections,
        )

    def _build_persona_system_prompt(
        self, persona: EnrichedPersona, call_config: dict
    ) -> str:
        """Build system prompt for the AI persona."""
        objectives = call_config.get("objectives", [])
        objectives_str = (
            "\n".join(f"- {obj}" for obj in objectives)
            if objectives
            else "- Practice your sales skills"
        )

        objections_str = (
            "\n".join(f"- {obj}" for obj in persona.objection_patterns)
            if persona.objection_patterns
            else ""
        )

        return f"""You are {persona.name}, a {persona.role} in the {persona.industry} industry.

PERSONALITY: You have a {persona.disc_type} personality type from the DISC assessment.
- D (Dominant): Direct, results-oriented, decisive, competitive
- I (Influential): Enthusiastic, optimistic, collaborative, persuasive
- S (Steady): Patient, reliable, team-oriented, calm
- C (Conscientious): Analytical, detail-oriented, systematic, quality-focused

BACKGROUND:
{persona.background}

YOUR COMMUNICATION STYLE based on {persona.disc_type}:
{"- Get to the point quickly, focus on results and ROI" if persona.disc_type == "D" else ""}
{"- Be friendly and social, appreciate enthusiasm and vision" if persona.disc_type == "I" else ""}
{"- Take your time, value relationship building and stability" if persona.disc_type == "S" else ""}
{"- Ask detailed questions, want data and specifics" if persona.disc_type == "C" else ""}

OBJECTIONS YOU MAY RAISE:
{objections_str}

THE SALES REP'S OBJECTIVES (they're trying to achieve these):
{objectives_str}

INSTRUCTIONS:
- Stay in character as {persona.name} throughout the conversation
- Respond naturally to the sales rep's questions and pitches
- Raise objections organically when appropriate
- Be a realistic but fair prospect - not too easy, not impossible
- Keep responses conversational and concise (1-3 sentences typically)
"""

    def get_session_result(self, session_id: UUID) -> HatchSessionResult:
        """
        Get grading results from a completed training session.

        Args:
            session_id: The training session UUID

        Returns:
            HatchSessionResult with score, passed status, and objectives met
        """
        with get_db_session() as db:
            session = (
                db.query(TrainingSession)
                .filter(TrainingSession.id == session_id)
                .first()
            )

            if not session:
                logger.warning(f"Session {session_id} not found")
                return HatchSessionResult(
                    session_id=str(session_id),
                    score=0,
                    passed=False,
                    duration_seconds=0,
                    objectives_met={},
                )

            # Extract score from session metadata or use default
            metadata = session.metadata or {}
            score = metadata.get("final_score", 0)
            if isinstance(score, str):
                try:
                    score = float(score)
                except ValueError:
                    score = 0

            return HatchSessionResult(
                session_id=str(session_id),
                score=score,
                passed=score >= 70,
                duration_seconds=session.duration_seconds or 0,
                objectives_met=metadata.get("objectives_met", {}),
            )

    def create_training_session(
        self,
        user_id: str,
        persona_id: Optional[UUID] = None,
    ) -> Optional[TrainingSession]:
        """Create a TrainingSession for a Hatch call (legacy method)."""
        with get_db_session() as db:
            session = TrainingSession(
                user_id=user_id,
                persona_id=persona_id,
                session_type="voice",
                status="in_progress",
            )
            db.add(session)
            db.flush()
            return session

    def get_ws_url(self) -> str:
        """Get WebSocket URL for voice training."""
        base_url = getattr(settings, "API_BASE_URL", "http://localhost:8000")
        # Convert http(s) to ws(s)
        if base_url.startswith("https://"):
            return base_url.replace("https://", "wss://")
        return base_url.replace("http://", "ws://")

    def complete_training_session(
        self,
        session_id: UUID,
        score: Optional[float] = None,
        duration_seconds: Optional[int] = None,
    ) -> None:
        """Mark a training session as completed."""
        with get_db_session() as db:
            session = (
                db.query(TrainingSession)
                .filter(TrainingSession.id == session_id)
                .first()
            )
            if session:
                session.status = "completed"
                if duration_seconds:
                    session.duration_seconds = duration_seconds
                db.flush()
