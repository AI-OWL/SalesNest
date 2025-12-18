"""
Training Session Business Logic
"""

from typing import Dict, List, Optional
from uuid import UUID

from app.ai.session_orchestrator import SessionOrchestrator
from app.features.personas.engine import PersonaEngine

from .data import TrainingData
from .dto import TrainingSessionCreate, TrainingSessionResponse


class TrainingEngine:
    """Business logic for training session operations"""

    def __init__(self, token: Optional[str] = None):
        """
        Initialize training engine

        Args:
            token: JWT token for user authentication (enables RLS)
        """
        self.data = TrainingData(token=token)
        self.active_sessions: Dict[str, SessionOrchestrator] = {}

    async def list_sessions(self, user_id: Optional[str] = None) -> List[TrainingSessionResponse]:
        """Retrieve training sessions with optional user filter"""
        if user_id:
            return await self.data.get_sessions_by_user(user_id)
        return await self.data.get_all_sessions()

    async def create_session(
        self, session: TrainingSessionCreate
    ) -> Optional[TrainingSessionResponse]:
        """Create a new training session"""
        # Validate persona exists
        persona_engine = PersonaEngine()
        persona = await persona_engine.get_persona(session.persona_id)

        if not persona:
            raise ValueError(f"Persona {session.persona_id} not found")

        # Create session in database
        return await self.data.create_session(session)

    async def get_session(self, session_id: str) -> Optional[TrainingSessionResponse]:
        """Get a specific training session"""
        return await self.data.get_session_by_id(session_id)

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
            return None

        # Get persona
        persona_engine = PersonaEngine()
        persona = await persona_engine.get_persona(session.persona_id)
        if not persona:
            return None

        # Create orchestrator
        orchestrator = SessionOrchestrator(
            session_id=UUID(session_id),
            user_id=UUID(session.user_id),
            persona=persona,
            openai_api_key=openai_api_key,
        )

        # Start session
        await orchestrator.start(scenario=scenario, voice=voice)

        # Store in active sessions
        self.active_sessions[session_id] = orchestrator

        return orchestrator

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
