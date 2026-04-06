"""
Scoring Data Layer (Database Operations using SQLAlchemy)
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.models import SessionScore

from .dto import ObjectionAnalysis, ObjectionDetail, ScoreBreakdown, SessionScoreResponse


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
        metrics: Dict,
        objections: Optional[Dict[str, Any]] = None,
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
            objections: Objection analysis data

        Returns:
            SessionScoreResponse if successful
        """
        try:
            sid = UUID(str(session_id).strip())
        except ValueError:
            print(f"Invalid session_id for scoring: {session_id}")
            return None

        try:
            with get_db_session() as db:
                # Check if score already exists
                existing_score = (
                    db.query(SessionScore).filter(SessionScore.session_id == sid).first()
                )

                feedback_data = {
                    "next_steps": next_steps,
                    "metrics": metrics,
                    "objections": objections
                    or {"total_raised": 0, "total_overcome": 0, "details": []},
                }

                if existing_score:
                    # Update existing
                    existing_score.tonality_score = scores.get("tonality", 0)
                    existing_score.pacing_score = scores.get("pacing", 0)
                    existing_score.objection_handling_score = scores.get("objection_handling", 0)
                    existing_score.talk_listen_ratio = scores.get("talk_listen_ratio", 0)
                    existing_score.overall_score = scores.get("overall", 0)
                    existing_score.strengths = strengths
                    existing_score.improvements = improvements
                    existing_score.feedback = feedback_data

                    return self._model_to_response(existing_score)
                else:
                    # Create new
                    new_score = SessionScore(
                        session_id=sid,
                        tonality_score=scores.get("tonality", 0),
                        pacing_score=scores.get("pacing", 0),
                        objection_handling_score=scores.get("objection_handling", 0),
                        talk_listen_ratio=scores.get("talk_listen_ratio", 0),
                        overall_score=scores.get("overall", 0),
                        strengths=strengths,
                        improvements=improvements,
                        feedback=feedback_data,
                    )
                    db.add(new_score)
                    db.flush()

                    return self._model_to_response(new_score)

        except Exception as e:
            print(f"Error saving scores: {e}")
            return None

    async def delete_scores(self, session_id: str) -> bool:
        """Remove stored scores so the session can be re-analysed (e.g. after a bugfix)."""
        try:
            sid = UUID(str(session_id).strip())
        except ValueError:
            return False
        try:
            with get_db_session() as db:
                row = db.query(SessionScore).filter(SessionScore.session_id == sid).first()
                if not row:
                    return True
                db.delete(row)
                return True
        except Exception as e:
            print(f"Error deleting scores for {session_id}: {e}")
            return False

    async def get_scores(self, session_id: str) -> Optional[SessionScoreResponse]:
        """
        Get scores for a session.

        Args:
            session_id: UUID of the training session

        Returns:
            SessionScoreResponse if found
        """
        try:
            sid = UUID(str(session_id).strip())
        except ValueError:
            return None

        try:
            with get_db_session() as db:
                from app.models import TrainingSession

                score = db.query(SessionScore).filter(SessionScore.session_id == sid).first()

                if score:
                    response = self._model_to_response(score)

                    # Get XP data from gamification system
                    try:
                        from app.features.gamification.data import GamificationData
                        from app.features.gamification.engine import GamificationEngine

                        session = (
                            db.query(TrainingSession).filter(TrainingSession.id == sid).first()
                        )

                        if session:
                            user_id = str(session.user_id)
                            gamification_data = GamificationData()
                            stats = gamification_data.get_or_create_user_gamification(user_id)

                            # Check if XP was awarded for this session
                            from app.models import XpEvent

                            xp_event = (
                                db.query(XpEvent)
                                .filter(
                                    XpEvent.user_id == user_id,
                                    XpEvent.event_key == f"training_score:{session_id}",
                                )
                                .first()
                            )

                            if xp_event:
                                response.xp_awarded = int(xp_event.xp_amount)
                                response.xp_total = int(stats.xp_total or 0)
                                response.level = int(stats.level or 1)
                                response.xp_in_level = int(stats.xp_in_level or 0)
                                response.xp_to_next = int(stats.xp_to_next or 100)
                    except Exception as e:
                        # Non-fatal - just don't include XP data
                        print(f"[Scoring] Could not fetch XP data: {e}")

                    return response

                return None

        except Exception as e:
            print(f"Error fetching scores: {e}")
            return None

    def _model_to_response(self, score: SessionScore) -> SessionScoreResponse:
        """Convert SQLAlchemy model to response DTO"""
        feedback = score.feedback or {}

        # Parse objections from feedback
        objections_data = feedback.get(
            "objections", {"total_raised": 0, "total_overcome": 0, "details": []}
        )
        objection_details = [
            ObjectionDetail(
                objection=d.get("objection", ""),
                overcome=d.get("overcome", False),
                rep_response=d.get("rep_response", ""),
                better_response=d.get("better_response"),
            )
            for d in objections_data.get("details", [])
        ]

        return SessionScoreResponse(
            session_id=str(score.session_id),
            scores=ScoreBreakdown(
                tonality=(int(float(score.tonality_score)) if score.tonality_score else 0),
                pacing=int(float(score.pacing_score)) if score.pacing_score else 0,
                objection_handling=(
                    int(float(score.objection_handling_score))
                    if score.objection_handling_score
                    else 0
                ),
                talk_listen_ratio=(
                    int(float(score.talk_listen_ratio)) if score.talk_listen_ratio else 0
                ),
                overall=int(float(score.overall_score)) if score.overall_score else 0,
            ),
            objections=ObjectionAnalysis(
                total_raised=objections_data.get("total_raised", 0),
                total_overcome=objections_data.get("total_overcome", 0),
                details=objection_details,
            ),
            strengths=score.strengths or [],
            improvements=score.improvements or [],
            next_steps=feedback.get("next_steps", []),
            metrics=feedback.get("metrics", {}),
        )
