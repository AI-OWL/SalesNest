"""
Training Session Business Logic - ENHANCED VERSION
"""

import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.ai.session_orchestrator import SessionOrchestrator
from app.features.personas.engine import PersonaEngine

from .data import TrainingData
from .dto import TrainingSessionCreate, TrainingSessionResponse

logger = logging.getLogger(__name__)


def _lead_uuid(lead_id: Optional[str]) -> Optional[UUID]:
    """Parse training session lead_id string into UUID."""
    if not lead_id:
        return None
    try:
        return UUID(str(lead_id).strip())
    except (ValueError, AttributeError):
        return None


def _objections_and_talking_points_from_scouting(
    scouting_report: Any,
) -> tuple[List[str], List[str]]:
    """
    Map intelligence ScoutingReportResponse to fallback persona lists.

    Older code referenced common_objections / talking_points; current DTO uses
    conversation.pain_points, ice_breakers, shared_interests, etc.
    """
    default_obj = [
        "Budget constraints",
        "Timeline concerns",
        "ROI justification needed",
    ]
    default_topics = [
        "Value proposition",
        "Key differentiators",
        "Customer success stories",
    ]
    if scouting_report is None:
        return default_obj, default_topics

    conv = scouting_report.conversation
    objections = list(conv.pain_points or [])
    talking_points: List[str] = []
    talking_points.extend(conv.ice_breakers or [])
    talking_points.extend(conv.shared_interests or [])
    talking_points.extend(conv.recent_news or [])
    for t in scouting_report.communication_tips or []:
        if t and t not in talking_points:
            talking_points.append(t)

    if not objections:
        objections = list(default_obj)
    if not talking_points:
        talking_points = list(default_topics)
    return objections[:12], talking_points[:12]


class TrainingEngine:
    """Business logic for training session operations"""

    def __init__(self, token: Optional[str] = None):
        """
        Initialize training engine

        Args:
            token: JWT token for user authentication (enables RLS)
        """
        self.data = TrainingData(token=token)
        self.token = token  # Added: store token for persona generation
        self.active_sessions: Dict[str, SessionOrchestrator] = {}

    async def list_sessions(
        self, user_id: Optional[str] = None, limit: Optional[int] = None
    ) -> List[TrainingSessionResponse]:
        """Retrieve training sessions with optional user filter and limit (e.g. dashboard recent list)."""
        if user_id:
            return await self.data.get_sessions_by_user(user_id, limit=limit)
        all_sessions = await self.data.get_all_sessions()
        if limit is not None and limit > 0:
            return all_sessions[:limit]
        return all_sessions

    async def create_session(
        self, session: TrainingSessionCreate
    ) -> Optional[TrainingSessionResponse]:
        """
        Create a new training session with optional persona generation fallback.

        ENHANCED: Now handles missing persona_id gracefully by:
        1. Attempting to generate persona from lead if missing
        2. Creating session without persona if generation fails
        3. Supporting both "Train on Leads" and "AI Practice" modes
        """

        # ===========================================================
        # NEW: Handle missing persona_id with fallback generation
        # ===========================================================
        if not session.persona_id:
            if session.lead_id:
                # Case 1: "Train on Leads" mode - try to generate persona from lead

                try:
                    persona = await self._generate_persona_from_lead(
                        session.lead_id, session.user_id
                    )
                    if persona and persona.id:
                        session.persona_id = persona.id
                        pass
                    else:
                        pass

                except Exception as e:
                    print(f" Persona generation failed: {e}")
                    # Continue without persona - that's OK now!
            else:
                # Case 2: "AI Practice" mode - no lead, no persona needed
                pass

        # ===========================================================
        # Validate persona if provided
        # ===========================================================
        if session.persona_id:
            persona_engine = PersonaEngine()
            persona = await persona_engine.get_persona(session.persona_id)

            if not persona:
                # Persona ID provided but doesn't exist - this is an error
                raise ValueError(f"Persona {session.persona_id} not found")
            else:
                pass

        # ===========================================================
        # Create session in database
        # ===========================================================
        return await self.data.create_session(session)

    async def _generate_persona_from_lead(self, lead_id: str, user_id: str):
        """
        Generate a persona from lead data as fallback.

        This is called when a session is created without persona_id but with lead_id.
        It attempts to generate a persona using the persona service.

        Args:
            lead_id: The lead to generate persona from
            user_id: Training user creating the persona (required for persistence)

        Returns:
            Persona object or None if generation fails
        """
        try:
            from app.features.personas.persona_generator_service import PersonaGeneratorService

            lid = _lead_uuid(lead_id)
            uid = UUID(str(user_id).strip()) if user_id else None
            if not lid or not uid:
                print(f" Invalid lead_id or user_id for persona generation")
                return None

            print(f" Generating persona from lead {lid}...")

            persona_service = PersonaGeneratorService(llm_provider="openai")
            persona = await persona_service.generate_persona_from_lead(
                lead_id=lid,
                user_id=uid,
                use_scouting_report=True,
            )

            print(f" Persona generated successfully")
            return persona

        except Exception as e:
            print(f" Error generating persona from lead: {e}")
            import traceback

            traceback.print_exc()
            return None

    async def get_session(self, session_id: str) -> Optional[TrainingSessionResponse]:
        """
        Get a specific training session.

        ENHANCED: Now handles sessions without persona gracefully.
        """
        session = await self.data.get_session_by_id(session_id)

        if session and not session.persona_id:
            if session.lead_id:
                print(
                    f"Session {session_id}: no persona_id (voice will use lead/generic fallback if needed)"
                )
            else:
                print(
                    f"Session {session_id}: no persona_id, no lead - AI Practice or generic fallback"
                )

        return session

    async def complete_session(
        self,
        session_id: str,
        duration_seconds: Optional[int] = None,
        *,
        schedule_evaluation: bool = True,
    ) -> bool:
        """Mark the session complete; optionally enqueue scoring + report card."""
        ok = await self.data.complete_session(session_id, duration_seconds=duration_seconds)
        if ok and schedule_evaluation:
            try:
                from app.features.feedback.background import schedule_report_card_generation
                from app.features.scoring.background import schedule_score_session

                schedule_score_session(session_id)
                schedule_report_card_generation(session_id)
            except Exception:
                logger.exception("complete_session: failed to schedule scoring for %s", session_id)
        return ok

    async def abandon_session(self, session_id: str) -> bool:
        """Abandon a session that never became a real practice attempt."""
        return await self.data.abandon_session(session_id)

    async def start_voice_session(
        self,
        session_id: str,
        openai_api_key: str,
        scenario: Optional[str] = None,
        voice: Optional[str] = None,
        defer_greeting: bool = False,
    ) -> Optional[SessionOrchestrator]:
        """
        Deprecated — real-time voice runs on apps/voice-agent (LiveKit).

        Start a voice training session with AI (legacy SessionOrchestrator).

        Args:
            session_id: UUID of the training session
            openai_api_key: OpenAI API key
            scenario: Optional scenario context
            voice: Optional voice override

        Returns:
            SessionOrchestrator instance or None if failed
        """
        # Get session from database
        session = await self.get_session(session_id)
        if not session:
            print(f" Session {session_id} not found")
            return None

        # ===========================================================
        # NEW: Get persona if available, build fallback if not
        # ===========================================================
        persona = None
        persona_engine = PersonaEngine()

        if session.persona_id:
            # Try to load persona
            persona = await persona_engine.get_persona(session.persona_id)
            if persona:
                print(f"Using persona: {session.persona_id}")
            else:
                print(f" Persona {session.persona_id} not found - will use fallback")
        else:
            print(f"Session has no persona - will use fallback")

        # If no persona, try to build one from lead data
        if not persona and session.lead_id:
            print(f" Building fallback persona from lead {session.lead_id}")
            persona = await self._build_persona_from_lead(session.lead_id)

        # If still no persona, use generic defaults
        if not persona:
            print(f" No persona or lead data - using generic defaults")
            persona = self._build_generic_persona()

        # ===========================================================
        # Resolve organization_id and call_type for seller context
        # ===========================================================
        organization_id = None
        call_type = "playground"
        scouting_report_obj = None

        try:
            from app.database import get_db_session
            from app.models import Profile

            with get_db_session() as db:
                profile = db.query(Profile).filter(Profile.id == session.user_id).first()
                if profile and profile.organization_id:
                    from app.features.auth.store_access import active_org_id

                    organization_id = active_org_id(profile, db)
        except Exception as e:
            print(f"Could not resolve organization_id: {e}")

        # Determine call type from session metadata
        metadata = getattr(session, "session_metadata", None) or {}
        if isinstance(metadata, dict):
            mode = metadata.get("mode", "")
            if mode == "playground":
                call_type = "playground"
            elif session.lead_id:
                call_type = "train_on_lead"

        # Load scouting report for lead-based sessions
        if session.lead_id and call_type == "train_on_lead":
            try:
                from app.features.intelligence.engine import IntelligenceEngine

                lid = _lead_uuid(session.lead_id)
                if lid:
                    intel = IntelligenceEngine(token=self.token)
                    scouting_report_obj = await intel.get_scouting_report(lid)
            except Exception:
                pass

        # ===========================================================
        # Create orchestrator with available persona + seller context
        # ===========================================================
        from app.voice import roleplay_guidelines as guidelines

        if isinstance(metadata, dict):
            metadata = guidelines.stamp(metadata, guidelines.load(organization_id))

        orchestrator = SessionOrchestrator(
            session_id=UUID(session_id),
            user_id=UUID(session.user_id),
            persona=persona,
            openai_api_key=openai_api_key,
            organization_id=organization_id,
            call_type=call_type,
            scouting_report=scouting_report_obj,
            session_metadata=metadata if isinstance(metadata, dict) else {},
        )

        # Start session
        await orchestrator.start(scenario=scenario, voice=voice, defer_greeting=defer_greeting)

        # Store in active sessions
        self.active_sessions[session_id] = orchestrator

        print(f" Voice session started for {session_id}")
        return orchestrator

    async def _build_persona_from_lead(self, lead_id: str) -> Optional[dict]:
        """
        Build a minimal persona from lead data as fallback.

        This is used when a session has no persona but has a lead.
        It creates a basic persona structure from the lead's information.

        Args:
            lead_id: The lead ID to build persona from

        Returns:
            Dictionary with persona-like structure or None
        """
        try:
            from app.features.intelligence.engine import IntelligenceEngine

            lid = _lead_uuid(lead_id)
            if not lid:
                print(f" Lead {lead_id} is not a valid UUID")
                return None

            intel = IntelligenceEngine(token=self.token)
            lead = await intel.get_lead(lid)

            if not lead:
                print(f" Lead {lead_id} not found")
                return None

            scouting_report = None
            try:
                scouting_report = await intel.get_scouting_report(lid)
            except Exception as e:
                print(f" Could not load scouting report: {e}")

            objections, talking_points = _objections_and_talking_points_from_scouting(
                scouting_report
            )

            display_name = (lead.full_name or "").strip() or (
                f"{lead.first_name or ''} {lead.last_name or ''}".strip()
            )
            if not display_name:
                display_name = "Prospect"

            fallback_persona = {
                "id": f"fallback-{lead_id}",
                "lead_id": lead_id,
                "name": display_name,
                "company": lead.company_name or "Unknown Company",
                "role": lead.job_title or "Professional",
                "personality_type_16": "ENTJ",  # Default: Assertive decision-maker
                "persona_cluster": "Professional",
                "communication_style_16": "Direct and goal-oriented",
                "objections": objections,
                "talking_points": talking_points,
            }

            print(f"Built fallback persona from lead data")
            return fallback_persona

        except Exception as e:
            print(f" Error building persona from lead: {e}")
            return None

    def _build_generic_persona(self) -> dict:
        """
        Build a generic persona for sessions without lead or persona.

        This is the ultimate fallback used when we have neither
        persona_id nor lead_id.

        Returns:
            Dictionary with basic persona structure
        """
        return {
            "id": "generic-persona",
            "name": "Prospect",
            "company": "Target Company",
            "role": "Decision Maker",
            "personality_type_16": "ENTJ",
            "persona_cluster": "Professional",
            "communication_style_16": "Professional and inquisitive",
            "objections": [
                "Price concerns",
                "Timeline questions",
                "Feature requirements",
                "Need to see ROI",
            ],
            "buyer_interests": [
                "Understanding whether this fits our needs",
                "Pricing and timeline",
                "What makes this different from alternatives",
            ],
        }

    async def end_voice_session(self, session_id: str) -> Optional[Dict]:
        """
        End a voice training session.

        Args:
            session_id: UUID of the training session

        Returns:
            Session summary or None if not found
        """
        orchestrator = self.active_sessions.get(session_id)
        if not orchestrator:
            return None

        # End session
        summary = await orchestrator.end()

        # Remove from active sessions
        del self.active_sessions[session_id]

        return summary

    def get_active_session(self, session_id: str) -> Optional[SessionOrchestrator]:
        """
        Get an active session orchestrator.

        Args:
            session_id: UUID of the training session

        Returns:
            SessionOrchestrator or None if not active
        """
        return self.active_sessions.get(session_id)
