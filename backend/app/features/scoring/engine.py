"""
Scoring Engine

Business logic for analyzing sessions and generating scores.
"""
from typing import Optional
from app.ai.transcript_analyzer import TranscriptAnalyzer
from app.features.training.data import TrainingData
from app.features.personas.engine import PersonaEngine
from .data import ScoringData
from .dto import SessionScoreResponse


class ScoringEngine:
    """Scoring engine for training sessions"""

    def __init__(self, openai_api_key: str):
        """
        Initialize scoring engine.

        Args:
            openai_api_key: OpenAI API key for transcript analysis
        """
        self.analyzer = TranscriptAnalyzer(openai_api_key)
        self.training_data = TrainingData(use_admin=True)
        self.scoring_data = ScoringData()
        self.persona_engine = PersonaEngine()

    async def score_session(self, session_id: str) -> Optional[SessionScoreResponse]:
        """
        Analyze a training session and generate scores.

        Args:
            session_id: UUID of the training session

        Returns:
            SessionScoreResponse with scores and feedback
        """
        # Get session from database
        session = await self.training_data.get_session_by_id(session_id)
        if not session:
            print(f"Session {session_id} not found")
            return None

        # Get transcript
        transcript_data = await self.training_data.get_session_transcript(session_id)
        if not transcript_data or not transcript_data.get('transcript'):
            print(f"No transcript found for session {session_id}")
            return None

        transcript = transcript_data['transcript']

        # Get persona details
        persona = await self.persona_engine.get_persona(session.persona_id)
        if not persona:
            print(f"Persona {session.persona_id} not found")
            return None

        # Analyze transcript
        analysis = self.analyzer.analyze_transcript(
            transcript=transcript,
            persona_name=persona.name,
            persona_disc_type=persona.disc_type
        )

        # Save scores to database
        score_response = await self.scoring_data.save_scores(
            session_id=session_id,
            scores=analysis['scores'],
            strengths=analysis.get('strengths', []),
            improvements=analysis.get('improvements', []),
            next_steps=analysis.get('next_steps', []),
            metrics=analysis.get('metrics', {})
        )

        return score_response

    async def get_session_scores(self, session_id: str) -> Optional[SessionScoreResponse]:
        """
        Get existing scores for a session.

        Args:
            session_id: UUID of the training session

        Returns:
            SessionScoreResponse if scores exist, None otherwise
        """
        return await self.scoring_data.get_scores(session_id)
