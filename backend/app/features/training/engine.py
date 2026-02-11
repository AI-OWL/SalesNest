"""
Training Session Business Logic - ENHANCED VERSION
"""

import asyncio
import time
from typing import Dict, List, Optional
from uuid import UUID

from app.ai.hybrid_voice.personaplex_connector import PersonaPlexConnector
from app.ai.session_orchestrator import SessionOrchestrator
from app.config import settings
from app.features.personas.engine import PersonaEngine

from .data import TrainingData
from .dto import TrainingSessionCreate, TrainingSessionResponse

# Pre-warmed PersonaPlex connection so first voice session has no delay (created when user calls warm-voice).
_warm_voice_connector: Optional[PersonaPlexConnector] = None
_warm_voice_lock = asyncio.Lock()
_warm_voice_created_at: Optional[float] = None
WARM_VOICE_MAX_AGE_SEC = 300  # 5 min


async def _ensure_warm_voice_connector() -> None:
    """Create and store a connected PersonaPlex connector if missing or expired (call with lock held)."""
    global _warm_voice_connector, _warm_voice_created_at
    now = time.monotonic()
    if _warm_voice_connector is not None and _warm_voice_created_at is not None:
        if now - _warm_voice_created_at < WARM_VOICE_MAX_AGE_SEC and _warm_voice_connector.is_connected:
            return
        try:
            await _warm_voice_connector.disconnect()
        except Exception:
            pass
        _warm_voice_connector = None
    conn = PersonaPlexConnector(url=settings.PERSONAPLEX_URL, voice_prompt="NATF2.pt")
    await conn.connect(
        text_prompt=conn.FAST_START_PROMPT,
        voice_prompt="NATF2.pt",
        seed=42424242,
        fast_start=True,
    )
    _warm_voice_connector = conn
    _warm_voice_created_at = now


async def take_warm_voice_connector() -> Optional[PersonaPlexConnector]:
    """Take the pre-warmed connector if valid; caller owns it. Returns None if none or expired."""
    global _warm_voice_connector, _warm_voice_created_at
    async with _warm_voice_lock:
        if _warm_voice_connector is None or _warm_voice_created_at is None:
            return None
        if not _warm_voice_connector.is_connected:
            _warm_voice_connector = None
            _warm_voice_created_at = None
            return None
        if time.monotonic() - _warm_voice_created_at > WARM_VOICE_MAX_AGE_SEC:
            _warm_voice_connector = None
            _warm_voice_created_at = None
            return None
        conn = _warm_voice_connector
        _warm_voice_connector = None
        _warm_voice_created_at = None
        return conn


class TrainingEngine:
    """Business logic for training session operations"""

    def __init__(self, token: Optional[str] = None):
        """
        Initialize training engine

        Args:
            token: JWT token for user authentication (enables RLS)
        """
        self.data = TrainingData(token=token)
        self.token = token  # ← ADDED: Store token for persona generation
        self.active_sessions: Dict[str, SessionOrchestrator] = {}

    async def warm_voice_background(self) -> None:
        """
        Create a PersonaPlex connection in the background so the next voice session starts with no delay.
        Safe to call after login or when user lands on training UI; returns immediately.
        """
        async def _do_warm():
            async with _warm_voice_lock:
                await _ensure_warm_voice_connector()
        asyncio.create_task(_do_warm())

    async def list_sessions(self, user_id: Optional[str] = None) -> List[TrainingSessionResponse]:
        """Retrieve training sessions with optional user filter"""
        if user_id:
            return await self.data.get_sessions_by_user(user_id)
        return await self.data.get_all_sessions()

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

        # ═══════════════════════════════════════════════════════════
        # NEW: Handle missing persona_id with fallback generation
        # ═══════════════════════════════════════════════════════════
        if not session.persona_id:
            if session.lead_id:
                # Case 1: "Train on Leads" mode - try to generate persona from lead
                print(f" No persona_id provided for session with lead {session.lead_id}")
                print(f" Attempting to generate persona from lead...")

                try:
                    persona = await self._generate_persona_from_lead(session.lead_id)
                    if persona and persona.id:
                        session.persona_id = persona.id
                        print(f" Successfully generated persona: {persona.id}")
                    else:
                        print(f" Persona generation returned None")
                        print(f"ℹ Session will be created without persona")

                except Exception as e:
                    print(f" Persona generation failed: {e}")
                    print(f"ℹ Session will be created without persona")
                    # Continue without persona - that's OK now!
            else:
                # Case 2: "AI Practice" mode - no lead, no persona needed
                print(f"ℹ Creating session without persona or lead (AI Practice mode)")

        # ═══════════════════════════════════════════════════════════
        # Validate persona if provided
        # ═══════════════════════════════════════════════════════════
        if session.persona_id:
            persona_engine = PersonaEngine()
            persona = await persona_engine.get_persona(session.persona_id)

            if not persona:
                # Persona ID provided but doesn't exist - this is an error
                print(f" Persona {session.persona_id} not found in database")
                raise ValueError(f"Persona {session.persona_id} not found")
            else:
                print(f" Validated persona: {session.persona_id}")

        # ═══════════════════════════════════════════════════════════
        # Create session in database
        # ═══════════════════════════════════════════════════════════
        print(f" Creating session:")
        print(f"   - user_id: {session.user_id}")
        print(f"   - persona_id: {session.persona_id or 'None'}")
        print(f"   - lead_id: {session.lead_id or 'None'}")
        print(f"   - session_type: {session.session_type}")

        return await self.data.create_session(session)

    async def _generate_persona_from_lead(self, lead_id: str):
        """
        Generate a persona from lead data as fallback.

        This is called when a session is created without persona_id but with lead_id.
        It attempts to generate a persona using the persona service.

        Args:
            lead_id: The lead to generate persona from

        Returns:
            Persona object or None if generation fails
        """
        try:
            from app.features.personas.service import PersonaGeneratorService

            print(f" Generating persona from lead {lead_id}...")

            # Initialize persona generator service
            persona_service = PersonaGeneratorService(token=self.token)

            # Generate persona using scouting report
            persona = await persona_service.generate_persona_from_lead(
                lead_id=lead_id, use_scouting_report=True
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
            print(f"Session {session_id} has no persona - AI Practice or fallback mode")

        return session

    async def complete_session(self, session_id: str) -> bool:
        """Complete a training session and calculate scores"""
        # TODO Phase 3: Add scoring logic here
        # - Analyze conversation transcript
        # - Calculate performance scores (tonality, pacing, etc.)
        # - Save scores to session_scores table
        return await self.data.complete_session(session_id)

    async def start_voice_session(
        self,
        session_id: str,
        openai_api_key: str,
        scenario: Optional[str] = None,
        voice: Optional[str] = None,
    ) -> Optional[SessionOrchestrator]:
        """
        Start a voice training session with AI.

        ENHANCED: Now handles sessions without persona by using lead data or generic defaults.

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

        # ═══════════════════════════════════════════════════════════
        # NEW: Get persona if available, build fallback if not
        # ═══════════════════════════════════════════════════════════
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

        # ═══════════════════════════════════════════════════════════
        # Create orchestrator with available persona (use pre-warmed connector if ready)
        # ═══════════════════════════════════════════════════════════
        warm_conn = await take_warm_voice_connector()
        orchestrator = SessionOrchestrator(
            session_id=UUID(session_id),
            user_id=UUID(session.user_id),
            persona=persona,
            openai_api_key=openai_api_key,
            warm_voice_connector=warm_conn,
        )

        # Start session
        await orchestrator.start(scenario=scenario, voice=voice)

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
            from app.features.leads.engine import LeadEngine

            lead_engine = LeadEngine(token=self.token)
            lead = await lead_engine.get_lead(lead_id)

            if not lead:
                print(f" Lead {lead_id} not found")
                return None

            # Try to get scouting report for additional context
            scouting_report = None
            try:
                scouting_report = await lead_engine.get_scouting_report(lead_id)
            except Exception as e:
                print(f" Could not load scouting report: {e}")

            # Build persona-like structure from lead data
            fallback_persona = {
                "id": f"fallback-{lead_id}",
                "lead_id": lead_id,
                "name": f"{lead.first_name} {lead.last_name}",
                "company": lead.company_name or "Unknown Company",
                "role": lead.job_title or "Professional",
                "personality_type_16": "ENTJ",  # Default: Assertive decision-maker
                "persona_cluster": "Professional",
                "communication_style_16": "Direct and goal-oriented",
                "objections": (
                    scouting_report.common_objections
                    if scouting_report
                    else [
                        "Budget constraints",
                        "Timeline concerns",
                        "ROI justification needed",
                    ]
                ),
                "talking_points": (
                    scouting_report.talking_points
                    if scouting_report
                    else [
                        "Value proposition",
                        "Key differentiators",
                        "Customer success stories",
                    ]
                ),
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
            "name": "Potential Customer",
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
            "talking_points": [
                "Address pain points",
                "Demonstrate value",
                "Build trust",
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
