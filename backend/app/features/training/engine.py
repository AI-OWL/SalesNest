"""
Training Session Business Logic
"""
from typing import List, Optional
from .dto import TrainingSessionCreate, TrainingSessionResponse
from .data import TrainingData


class TrainingEngine:
    """Business logic for training session operations"""

    def __init__(self):
        self.data = TrainingData()

    async def list_sessions(self, user_id: Optional[str] = None) -> List[TrainingSessionResponse]:
        """Retrieve training sessions with optional user filter"""
        if user_id:
            return await self.data.get_sessions_by_user(user_id)
        return await self.data.get_all_sessions()

    async def create_session(self, session: TrainingSessionCreate) -> TrainingSessionResponse:
        """Create a new training session"""
        # Add business logic here:
        # - Validate user and persona exist
        # - Initialize AI conversation
        # - Set up session state
        return await self.data.create_session(session)

    async def get_session(self, session_id: str) -> Optional[TrainingSessionResponse]:
        """Get a specific training session"""
        return await self.data.get_session_by_id(session_id)

    async def complete_session(self, session_id: str) -> bool:
        """Complete a training session and calculate scores"""
        # Add business logic here:
        # - Analyze conversation transcript
        # - Calculate performance scores (tonality, pacing, etc.)
        # - Update session status
        return await self.data.complete_session(session_id)
