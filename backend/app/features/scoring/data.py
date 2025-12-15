"""
Scoring Data Layer (Database Operations using SQLAlchemy)
"""
from typing import Optional, List, Dict
from datetime import datetime
from app.database import get_db_session
from app.models import SessionScore
from .dto import SessionScoreResponse, ScoreBreakdown


class ScoringData:
    """Data access layer for session scores using SQLAlchemy"""

    def __init__(self):
        pass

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
            with get_db_session() as db:
                # Check if score already exists
                existing_score = db.query(SessionScore).filter(
                    SessionScore.session_id == session_id
                ).first()

                if existing_score:
                    # Update existing
                    existing_score.tonality_score = scores.get('tonality', 0)
                    existing_score.pacing_score = scores.get('pacing', 0)
                    existing_score.objection_handling_score = scores.get('objection_handling', 0)
                    existing_score.talk_listen_ratio = scores.get('talk_listen_ratio', 0)
                    existing_score.overall_score = scores.get('overall', 0)
                    existing_score.strengths = strengths
                    existing_score.improvements = improvements
                    existing_score.feedback = {"next_steps": next_steps, "metrics": metrics}

                    return self._model_to_response(existing_score)
                else:
                    # Create new
                    new_score = SessionScore(
                        session_id=session_id,
                        tonality_score=scores.get('tonality', 0),
                        pacing_score=scores.get('pacing', 0),
                        objection_handling_score=scores.get('objection_handling', 0),
                        talk_listen_ratio=scores.get('talk_listen_ratio', 0),
                        overall_score=scores.get('overall', 0),
                        strengths=strengths,
                        improvements=improvements,
                        feedback={"next_steps": next_steps, "metrics": metrics}
                    )
                    db.add(new_score)
                    db.flush()

                    return self._model_to_response(new_score)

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
            with get_db_session() as db:
                score = db.query(SessionScore).filter(
                    SessionScore.session_id == session_id
                ).first()

                if score:
                    return self._model_to_response(score)

                return None

        except Exception as e:
            print(f"Error fetching scores: {e}")
            return None

    def _model_to_response(self, score: SessionScore) -> SessionScoreResponse:
        """Convert SQLAlchemy model to response DTO"""
        feedback = score.feedback or {}
        return SessionScoreResponse(
            session_id=str(score.session_id),
            scores=ScoreBreakdown(
                tonality=float(score.tonality_score) if score.tonality_score else 0,
                pacing=float(score.pacing_score) if score.pacing_score else 0,
                objection_handling=float(score.objection_handling_score) if score.objection_handling_score else 0,
                talk_listen_ratio=float(score.talk_listen_ratio) if score.talk_listen_ratio else 0,
                overall=float(score.overall_score) if score.overall_score else 0
            ),
            strengths=score.strengths or [],
            improvements=score.improvements or [],
            next_steps=feedback.get("next_steps", []),
            metrics=feedback.get("metrics", {})
        )
