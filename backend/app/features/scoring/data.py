"""
Scoring Data Layer
"""
from typing import Optional, List, Dict
from datetime import datetime
from app.database import get_supabase_admin
from .dto import SessionScoreResponse, ScoreBreakdown


class ScoringData:
    """Data access layer for session scores"""

    def __init__(self):
        self.db = get_supabase_admin()

    async def save_scores(
        self,
        session_id: str,
        scores: Dict[str, int],
        strengths: List[str],
        improvements: List[str],
        next_steps: List[str],
        metrics: Dict
    ) -> Optional[SessionScoreResponse]:
        """
        Save session scores to database.

        Args:
            session_id: UUID of the training session
            scores: Score breakdown dict
            strengths: List of identified strengths
            improvements: List of areas for improvement
            next_steps: List of actionable next steps
            metrics: Conversation metrics

        Returns:
            SessionScoreResponse if successful
        """
        try:
            score_data = {
                "session_id": session_id,
                "tonality_score": scores.get('tonality', 0),
                "pacing_score": scores.get('pacing', 0),
                "objection_handling_score": scores.get('objection_handling', 0),
                "talk_listen_ratio_score": scores.get('talk_listen_ratio', 0),
                "overall_score": scores.get('overall', 0),
                "strengths": strengths,
                "improvements": improvements,
                "next_steps": next_steps,
                "metrics": metrics,
                "created_at": datetime.now().isoformat()
            }

            # Upsert to session_scores table
            result = self.db.table("session_scores").upsert(score_data).execute()

            if result.data:
                return self._map_to_response(result.data[0])

            return None

        except Exception as e:
            print(f"Error saving scores: {e}")
            return None

    async def get_scores(self, session_id: str) -> Optional[SessionScoreResponse]:
        """
        Get scores for a session.

        Args:
            session_id: UUID of the training session

        Returns:
            SessionScoreResponse if found
        """
        try:
            result = self.db.table("session_scores").select("*").eq(
                "session_id", session_id
            ).single().execute()

            if result.data:
                return self._map_to_response(result.data)

            return None

        except Exception as e:
            print(f"Error fetching scores: {e}")
            return None

    def _map_to_response(self, score_data: dict) -> SessionScoreResponse:
        """Map database row to DTO"""
        return SessionScoreResponse(
            session_id=score_data["session_id"],
            scores=ScoreBreakdown(
                tonality=score_data["tonality_score"],
                pacing=score_data["pacing_score"],
                objection_handling=score_data["objection_handling_score"],
                talk_listen_ratio=score_data["talk_listen_ratio_score"],
                overall=score_data["overall_score"]
            ),
            strengths=score_data.get("strengths", []),
            improvements=score_data.get("improvements", []),
            next_steps=score_data.get("next_steps", []),
            metrics=score_data.get("metrics", {})
        )
