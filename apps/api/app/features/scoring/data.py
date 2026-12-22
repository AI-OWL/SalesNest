"""
Scoring Data Layer (Database Operations using SQLAlchemy)
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from starlette.concurrency import run_in_threadpool

from app.database import get_db_session
from app.models import SessionScore, TrainingSession

from .dto import ObjectionAnalysis, ObjectionDetail, ScoreBreakdown, SessionScoreResponse


def session_score_from_report_card_row(
    session_id: str, card: Any
) -> Optional[SessionScoreResponse]:
    """Map a report-card row onto SessionScoreResponse (no DB)."""
    if card is None or getattr(card, "overall_score", None) is None:
        return None
    metrics = card.metrics_json if isinstance(getattr(card, "metrics_json", None), dict) else {}

    def _dim(key: str, fallback: int) -> int:
        raw = metrics.get(key)
        if isinstance(raw, dict):
            raw = raw.get("score", raw.get("value"))
        try:
            return max(0, min(100, int(round(float(raw)))))
        except (TypeError, ValueError):
            return fallback

    overall = max(0, min(100, int(round(float(card.overall_score)))))
    highlights = (
        card.highlights_json if isinstance(getattr(card, "highlights_json", None), list) else []
    )
    strengths = [
        str(h.get("label") or h.get("coaching_note") or "").strip()
        for h in highlights
        if isinstance(h, dict) and str(h.get("type") or "") == "win"
    ]
    improvements = [
        str(h.get("label") or h.get("coaching_note") or "").strip()
        for h in highlights
        if isinstance(h, dict) and str(h.get("type") or "") in ("miss", "tip")
    ]
    headline = getattr(card, "headline", None)
    if headline:
        strengths = strengths or [str(headline)]
    return SessionScoreResponse(
        session_id=str(session_id),
        scores=ScoreBreakdown(
            tonality=_dim("tonality", overall),
            pacing=_dim("pacing", overall),
            objection_handling=_dim("objection_handling", overall),
            talk_listen_ratio=_dim("talk_listen_ratio", overall),
            overall=overall,
        ),
        strengths=[s for s in strengths if s][:6],
        improvements=[s for s in improvements if s][:6],
        next_steps=[],
        metrics={"source": "report_card"},
    )


class ScoringData:
    """Data access layer for session scores using SQLAlchemy"""

    def __init__(self):
        pass

    def _save_scores_sync(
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

                ts = db.query(TrainingSession).filter(TrainingSession.id == sid).first()
                if ts and str(ts.status or "").lower() == "in_progress":
                    ts.status = "completed"
                    if ts.completed_at is None:
                        ts.completed_at = datetime.now(timezone.utc)

                obj_score = scores.get("objection_handling")
                overall_val = int(scores.get("overall") or 0)

                if existing_score:
                    # Update existing
                    existing_score.tonality_score = scores.get("tonality", 0)
                    existing_score.pacing_score = scores.get("pacing", 0)
                    existing_score.objection_handling_score = obj_score
                    existing_score.talk_listen_ratio = scores.get("talk_listen_ratio", 0)
                    existing_score.overall_score = overall_val
                    existing_score.strengths = strengths
                    existing_score.improvements = improvements
                    existing_score.feedback = feedback_data
                    saved_row = existing_score
                else:
                    # Create new
                    new_score = SessionScore(
                        session_id=sid,
                        tonality_score=scores.get("tonality", 0),
                        pacing_score=scores.get("pacing", 0),
                        objection_handling_score=obj_score,
                        talk_listen_ratio=scores.get("talk_listen_ratio", 0),
                        overall_score=overall_val,
                        strengths=strengths,
                        improvements=improvements,
                        feedback=feedback_data,
                    )
                    db.add(new_score)
                    db.flush()
                    saved_row = new_score

                # Keep any existing SessionReportCard synced so Teams, Leaderboards,
                # Training History, and Analytics always show the exact same overall score.
                try:
                    from app.models.session_report_cards import SessionReportCard

                    card = (
                        db.query(SessionReportCard)
                        .filter(SessionReportCard.session_id == sid)
                        .first()
                    )
                    if card is not None:
                        card.overall_score = overall_val
                except Exception:
                    pass

                return self._model_to_response(saved_row)

        except Exception as e:
            print(f"Error saving scores: {e}")
            return None

    def _delete_scores_sync(self, session_id: str) -> bool:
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

    def _get_scores_sync(self, session_id: str) -> Optional[SessionScoreResponse]:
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

    def scores_from_report_card(self, session_id: str) -> Optional[SessionScoreResponse]:
        """Map a persisted report card onto the scores DTO when session_scores is still empty."""
        try:
            sid = UUID(str(session_id).strip())
        except ValueError:
            return None
        try:
            from app.models.session_report_cards import SessionReportCard

            with get_db_session() as db:
                card = (
                    db.query(SessionReportCard).filter(SessionReportCard.session_id == sid).first()
                )
                return session_score_from_report_card_row(str(sid), card)
        except Exception as e:
            print(f"Error mapping report card scores: {e}")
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

        metrics = feedback.get("metrics") if isinstance(feedback.get("metrics"), dict) else {}
        total_raised = int(objections_data.get("total_raised") or 0)
        obj_applicable = metrics.get("objection_handling_applicable")
        if obj_applicable is False or (
            score.objection_handling_score is None and total_raised == 0
        ):
            obj_score_out: Optional[int] = None
        elif score.objection_handling_score is not None:
            obj_score_out = int(round(float(score.objection_handling_score)))
        else:
            obj_score_out = None

        return SessionScoreResponse(
            session_id=str(score.session_id),
            scores=ScoreBreakdown(
                tonality=(
                    int(round(float(score.tonality_score)))
                    if score.tonality_score is not None
                    else 0
                ),
                pacing=(
                    int(round(float(score.pacing_score))) if score.pacing_score is not None else 0
                ),
                objection_handling=obj_score_out,
                talk_listen_ratio=(
                    int(round(float(score.talk_listen_ratio)))
                    if score.talk_listen_ratio is not None
                    else 0
                ),
                overall=(
                    int(round(float(score.overall_score))) if score.overall_score is not None else 0
                ),
            ),
            objections=ObjectionAnalysis(
                total_raised=total_raised,
                total_overcome=int(objections_data.get("total_overcome") or 0),
                details=objection_details,
            ),
            strengths=score.strengths or [],
            improvements=score.improvements or [],
            next_steps=feedback.get("next_steps", []),
            metrics=metrics,
        )

    # Async entry points run the sync SQLAlchemy work in the threadpool so the single
    # uvicorn worker keeps serving other requests (results pages poll /scores every 2s).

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
        return await run_in_threadpool(
            self._save_scores_sync,
            session_id,
            scores,
            strengths,
            improvements,
            next_steps,
            metrics,
            objections,
        )

    async def delete_scores(self, session_id: str) -> bool:
        return await run_in_threadpool(self._delete_scores_sync, session_id)

    async def get_scores(self, session_id: str) -> Optional[SessionScoreResponse]:
        return await run_in_threadpool(self._get_scores_sync, session_id)
