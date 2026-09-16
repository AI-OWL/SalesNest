"""
Scoring API Routes
"""

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query

from app.config import settings
from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import Lead, Persona, SessionScore, SessionTranscript, TrainingSession

from .dto import (
    GetScoresResponse,
    ObjectionAnalysis,
    ObjectionDetail,
    PracticeGradeResponse,
    PracticeSessionDetailResponse,
    ScoreBreakdown,
    SessionScoreResponse,
    TranscriptEntry,
)
from .engine import ScoringEngine

router = APIRouter()


@router.post("/sessions/{session_id}/score", response_model=SessionScoreResponse)
async def score_session(
    session_id: str,
    force: bool = Query(
        False,
        description="If true, discard saved scores and re-run OpenAI analysis (same session owner only).",
    ),
    current_user=Depends(get_current_user),
):
    """
    Analyze a training session and generate performance scores.

    This endpoint:
    1. Fetches the session transcript
    2. Analyzes it using OpenAI
    3. Generates scores across multiple dimensions
    4. Saves scores to database
    5. Returns detailed feedback
    """
    if force:
        from app.features.training.data import TrainingData

        td = TrainingData(use_admin=True)
        sess = await td.get_session_by_id(session_id)
        if not sess or str(sess.user_id) != str(current_user.id):
            raise HTTPException(status_code=403, detail="Not allowed to rescore this session")

    engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)

    scores = await engine.score_session(session_id, force=force)

    if not scores:
        raise HTTPException(status_code=404, detail="Session not found or transcript unavailable")

    return scores


@router.get("/sessions/{session_id}/score", response_model=GetScoresResponse)
async def get_session_score_alias(session_id: str, current_user=Depends(get_current_user)):
    """Compatibility alias — some clients poll GET /score; canonical path is GET /scores."""
    return await get_session_scores(session_id, current_user)


@router.get("/sessions/{session_id}/scores", response_model=GetScoresResponse)
async def get_session_scores(session_id: str, current_user=Depends(get_current_user)):
    """
    Get existing scores for a session.

    Returns 200 with status "ready" and scores when available.
    Returns 200 with status "pending" when scores are not generated yet (no 404).
    """
    engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)

    scores = await engine.get_session_scores(session_id)

    if scores:
        return GetScoresResponse(status="ready", scores=scores)

    # Transcript is often visible before session_scores lands. Kick scoring again
    # and surface a report-card snapshot if the feedback pipeline already finished.
    from app.features.scoring.background import schedule_score_session

    schedule_score_session(session_id)
    fallback = engine.scoring_data.scores_from_report_card(session_id)
    if fallback:
        return GetScoresResponse(status="ready", scores=fallback)

    return GetScoresResponse(status="pending", scores=None)


@router.get("/leads/{lead_id}/practice-grades", response_model=List[PracticeGradeResponse])
async def get_lead_practice_grades(lead_id: str, current_user=Depends(get_current_user)):
    """
    Get all practice grades for a specific lead.

    Returns completed sessions with scores, sorted by most recent first.
    """
    try:
        from sqlalchemy.orm import joinedload

        with get_db_session() as db:
            # Get completed sessions for this lead that have scores
            sessions = (
                db.query(TrainingSession)
                .options(
                    joinedload(TrainingSession.persona),
                    joinedload(TrainingSession.scores),
                )
                .filter(
                    TrainingSession.lead_id == lead_id,
                    TrainingSession.status == "completed",
                )
                .order_by(TrainingSession.completed_at.desc())
                .all()
            )

            grades = []
            for session in sessions:
                if session.scores:
                    grades.append(
                        PracticeGradeResponse(
                            session_id=str(session.id),
                            persona_name=(session.persona.name if session.persona else "Unknown"),
                            scores={
                                "tonality": int(session.scores.tonality_score or 0),
                                "pacing": int(session.scores.pacing_score or 0),
                                "objection_handling": int(
                                    session.scores.objection_handling_score or 0
                                ),
                                "talk_listen_ratio": int(session.scores.talk_listen_ratio or 0),
                                "overall": int(session.scores.overall_score or 0),
                            },
                            completed_at=(
                                session.completed_at.isoformat() if session.completed_at else ""
                            ),
                            duration_seconds=session.duration_seconds or 0,
                        )
                    )

            return grades

    except Exception as e:
        print(f"Error fetching practice grades: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch practice grades")


@router.get("/sessions/{session_id}/detail", response_model=PracticeSessionDetailResponse)
async def get_practice_session_detail(session_id: str, current_user=Depends(get_current_user)):
    """
    Get full details of a practice session including transcript, scores, and feedback.
    """
    try:
        from sqlalchemy.orm import joinedload

        with get_db_session() as db:
            # Get session with all related data
            session = (
                db.query(TrainingSession)
                .options(
                    joinedload(TrainingSession.persona),
                    joinedload(TrainingSession.scores),
                    joinedload(TrainingSession.lead),
                    joinedload(TrainingSession.transcripts),
                )
                .filter(TrainingSession.id == session_id)
                .first()
            )

            if not session:
                raise HTTPException(status_code=404, detail="Session not found")

            if not session.scores:
                raise HTTPException(status_code=404, detail="Session has no scores yet")

            # Parse feedback JSON for objections and next_steps
            feedback = session.scores.feedback or {}
            objections_data = feedback.get(
                "objections", {"total_raised": 0, "total_overcome": 0, "details": []}
            )

            # Build objection details
            objection_details = [
                ObjectionDetail(
                    objection=d.get("objection", ""),
                    overcome=d.get("overcome", False),
                    rep_response=d.get("rep_response", ""),
                    better_response=d.get("better_response"),
                )
                for d in objections_data.get("details", [])
            ]

            # Build transcript entries
            transcript_entries = [
                TranscriptEntry(
                    speaker=(
                        "user"
                        if str(t.speaker or "").lower() in ("user", "rep", "salesrep")
                        else "ai"
                    ),
                    message=(t.message or "").strip(),
                    timestamp=t.timestamp.isoformat() if t.timestamp else None,
                )
                for t in sorted(session.transcripts, key=lambda x: x.timestamp or x.created_at)
                if (t.message or "").strip()
            ]

            return PracticeSessionDetailResponse(
                session_id=str(session.id),
                lead_id=str(session.lead_id) if session.lead_id else None,
                lead_name=session.lead.full_name if session.lead else None,
                persona_id=str(session.persona_id),
                persona_name=session.persona.name if session.persona else "Unknown",
                scores=ScoreBreakdown(
                    tonality=int(session.scores.tonality_score or 0),
                    pacing=int(session.scores.pacing_score or 0),
                    objection_handling=int(session.scores.objection_handling_score or 0),
                    talk_listen_ratio=int(session.scores.talk_listen_ratio or 0),
                    overall=int(session.scores.overall_score or 0),
                    emotional_handling=(
                        int(feedback["emotional_handling"])
                        if feedback.get("emotional_handling") is not None
                        else None
                    ),
                ),
                objections=ObjectionAnalysis(
                    total_raised=objections_data.get("total_raised", 0),
                    total_overcome=objections_data.get("total_overcome", 0),
                    details=objection_details,
                ),
                strengths=session.scores.strengths or [],
                improvements=session.scores.improvements or [],
                next_steps=feedback.get("next_steps", []),
                transcript=transcript_entries,
                duration_seconds=session.duration_seconds or 0,
                completed_at=(session.completed_at.isoformat() if session.completed_at else None),
                metrics=feedback.get("metrics", {}),
            )

    except HTTPException:
        raise
    except Exception as e:
        print(f"Error fetching session detail: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch session details")
