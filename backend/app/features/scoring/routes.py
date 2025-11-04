"""
Scoring API Routes
"""
from fastapi import APIRouter, HTTPException, Depends
from app.features.auth.routes import get_current_user
from app.config import settings
from .engine import ScoringEngine
from .dto import SessionScoreResponse

router = APIRouter()


@router.post("/sessions/{session_id}/score", response_model=SessionScoreResponse)
async def score_session(
    session_id: str,
    current_user=Depends(get_current_user)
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
    engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)

    scores = await engine.score_session(session_id)

    if not scores:
        raise HTTPException(
            status_code=404,
            detail="Session not found or transcript unavailable"
        )

    return scores


@router.get("/sessions/{session_id}/scores", response_model=SessionScoreResponse)
async def get_session_scores(
    session_id: str,
    current_user=Depends(get_current_user)
):
    """
    Get existing scores for a session.

    If scores don't exist yet, returns 404.
    """
    engine = ScoringEngine(openai_api_key=settings.OPENAI_API_KEY)

    scores = await engine.get_session_scores(session_id)

    if not scores:
        raise HTTPException(
            status_code=404,
            detail="Scores not found for this session"
        )

    return scores
