"""
Scoring Engine

Business logic for analyzing sessions and generating scores.
Combines transcript analysis with audio analysis for comprehensive grading.
"""

import logging
from typing import Any, Dict, Literal, Optional, Tuple

from app.ai.audio_analyzer import AudioAnalyzer
from app.ai.transcript_analyzer import TranscriptAnalyzer
from app.features.feedback.feedback_text_filters import filter_feedback_string_list
from app.features.personas.engine import PersonaEngine
from app.features.storage import StorageEngine
from app.features.training.data import TrainingData

from .data import ScoringData
from .dto import SessionScoreResponse

logger = logging.getLogger(__name__)

ScoreSessionStatus = Literal["success", "not_found", "pending_transcript"]


class ScoringEngine:
    """
    Scoring engine for training sessions.

    Combines two analysis methods:
    1. Transcript analysis - evaluates content, objection handling, talk ratio
    2. Audio analysis - evaluates tone, pace, filler words, confidence
    """

    def __init__(self, openai_api_key: str):
        """
        Initialize scoring engine.

        Args:
            openai_api_key: OpenAI API key for analysis
        """
        self.transcript_analyzer = TranscriptAnalyzer(openai_api_key)
        self.audio_analyzer = AudioAnalyzer(openai_api_key)
        self.training_data = TrainingData(use_admin=True)
        self.scoring_data = ScoringData()
        self.persona_engine = PersonaEngine()
        self.storage = StorageEngine()

    async def score_session(
        self, session_id: str
    ) -> Tuple[ScoreSessionStatus, Optional[SessionScoreResponse]]:
        """
        Analyze a training session and generate comprehensive scores.

        Combines transcript analysis (content, objection handling) with
        audio analysis (tonality, pace, filler words) for full grading.

        Args:
            session_id: UUID of the training session

        Returns:
            (status, SessionScoreResponse) — use pending_transcript when transcript is not ready
            or has no user turns yet (caller should retry).
        """
        import asyncio

        # Return existing scores if already generated (avoid re-running AI analysis)
        existing = await self.scoring_data.get_scores(session_id)
        if existing:
            return ("success", existing)

        # Get session from database
        session = await self.training_data.get_session_by_id(session_id)
        if not session:
            logger.info("scoring.session_not_found session_id=%s", session_id)
            return ("not_found", None)

        # Get transcript with retry logic (transcript may still be flushing after hang-up)
        transcript_data = None
        max_attempts = 18
        for attempt in range(max_attempts):
            transcript_data = await self.training_data.get_session_transcript(session_id)
            if transcript_data and transcript_data.get("transcript"):
                break
            wait = min(2.0, 0.35 * (1.35**attempt))
            logger.info(
                "scoring.transcript_wait session_id=%s attempt=%s/%s sleep_s=%s",
                session_id,
                attempt + 1,
                max_attempts,
                round(wait, 2),
            )
            await asyncio.sleep(wait)

        if not transcript_data or not transcript_data.get("transcript"):
            logger.info("scoring.pending_transcript_empty session_id=%s", session_id)
            return ("pending_transcript", None)

        transcript = transcript_data["transcript"]
        if not any(
            str(t.get("role")) == "user" and str(t.get("content", "")).strip() for t in transcript
        ):
            logger.info("scoring.pending_transcript_no_user_turns session_id=%s", session_id)
            return ("pending_transcript", None)

        logger.info(
            "scoring.transcript_ready session_id=%s turns=%s",
            session_id,
            len(transcript),
        )

        # Get persona details (lead sessions should always have persona_id; fallback avoids hard 404)
        persona = None
        if session.persona_id:
            persona = await self.persona_engine.get_persona(session.persona_id)
        if not persona:
            from types import SimpleNamespace

            print(
                f"Persona missing for session {session_id}; scoring with generic customer profile"
            )
            persona = SimpleNamespace(name="Customer", disc_type="S")

        # 1 & 2. Analyze transcript and audio in parallel
        transcript_analysis, audio_analysis = await asyncio.gather(
            self.transcript_analyzer.analyze_transcript(
                transcript=transcript,
                persona_name=persona.name,
                persona_disc_type=persona.disc_type,
                session_id=session_id,
            ),
            self._analyze_session_audio(session_id, session.duration_seconds),
        )

        # 3. Combine scores from both analyses
        combined_scores = self._combine_scores(transcript_analysis, audio_analysis)

        # 4. Merge strengths, improvements, and next steps
        all_strengths = transcript_analysis.get("strengths", [])
        all_improvements = transcript_analysis.get("improvements", [])
        all_next_steps = transcript_analysis.get("next_steps", [])

        if audio_analysis and not audio_analysis.get("analysis_error"):
            all_strengths.extend(audio_analysis.get("vocal_strengths", []))
            all_improvements.extend(audio_analysis.get("vocal_improvements", []))

        all_strengths = filter_feedback_string_list(
            all_strengths, session_id=session_id, context="scoring.strengths"
        )
        all_improvements = filter_feedback_string_list(
            all_improvements, session_id=session_id, context="scoring.improvements"
        )
        all_next_steps = filter_feedback_string_list(
            all_next_steps, session_id=session_id, context="scoring.next_steps"
        )

        # 5. Combine metrics
        combined_metrics = transcript_analysis.get("metrics", {})
        if audio_analysis:
            combined_metrics["audio"] = audio_analysis.get("metrics", {})
            combined_metrics["audio_scores"] = audio_analysis.get("scores", {})

        # 6. Get objection analysis
        objections = transcript_analysis.get(
            "objections", {"total_raised": 0, "total_overcome": 0, "details": []}
        )

        # Save scores to database
        score_response = await self.scoring_data.save_scores(
            session_id=session_id,
            scores=combined_scores,
            strengths=all_strengths,
            improvements=all_improvements,
            next_steps=all_next_steps,
            metrics=combined_metrics,
            objections=objections,
        )

        # Award XP based on the saved score (idempotent per session_id)
        try:
            from app.features.gamification.engine import GamificationEngine

            gamification = GamificationEngine()
            award = gamification.award_training_xp_from_score(session_id)
            if score_response:
                score_response.xp_awarded = award.get("xp_awarded")
                score_response.xp_total = award.get("xp_total")
                score_response.level = award.get("level")
                score_response.xp_in_level = award.get("xp_in_level")
                score_response.xp_to_next = award.get("xp_to_next")
                score_response.achievements_unlocked = award.get("achievements_unlocked")
        except Exception as e:
            # Never fail scoring just because gamification failed
            print(f"[Gamification] XP award failed for session {session_id}: {e}")

        return ("success", score_response)

    async def _analyze_session_audio(
        self, session_id: str, duration_seconds: Optional[int] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Analyze audio for a session if available.

        Args:
            session_id: UUID of the training session
            duration_seconds: Session duration for context

        Returns:
            Audio analysis results or None if no audio
        """
        # Try to get audio from storage
        audio_data = self.storage.get_session_audio(session_id)

        if not audio_data:
            print(f"No audio found for session {session_id}, skipping audio analysis")
            return None

        print(f"Analyzing audio for session {session_id} ({len(audio_data)} bytes)")

        # Get duration from audio if not provided
        if not duration_seconds:
            duration_seconds = self.storage.get_audio_duration_seconds(audio_data)

        # Run audio analysis
        return await self.audio_analyzer.analyze_audio(
            audio_data=audio_data, duration_seconds=duration_seconds
        )

    def _combine_scores(
        self,
        transcript_analysis: Dict[str, Any],
        audio_analysis: Optional[Dict[str, Any]],
    ) -> Dict[str, int]:
        """
        Combine transcript and audio scores into final scores.

        Scoring logic:
        - Tonality: 70% audio vocal_confidence + 30% transcript tonality
        - Pacing: 70% audio speaking_pace + 30% transcript pacing
        - Objection handling: 100% transcript (content-based)
        - Talk/listen ratio: 100% transcript (content-based)
        - Overall: Weighted average

        If no audio, falls back to transcript-only scores.

        Args:
            transcript_analysis: Results from transcript analyzer
            audio_analysis: Results from audio analyzer (optional)

        Returns:
            Combined score breakdown
        """
        transcript_scores = transcript_analysis.get("scores", {})

        # If no audio analysis, return transcript scores directly
        if not audio_analysis or audio_analysis.get("analysis_error"):
            return transcript_scores

        audio_scores = audio_analysis.get("scores", {})

        # Combine tonality: prioritize audio (actual voice) over transcript inference
        tonality = int(
            audio_scores.get("vocal_confidence", 70) * 0.7
            + transcript_scores.get("tonality", 70) * 0.3
        )

        # Combine pacing: prioritize audio (actual pace) over transcript inference
        pacing = int(
            audio_scores.get("speaking_pace", 70) * 0.7 + transcript_scores.get("pacing", 70) * 0.3
        )

        # Objection handling: purely content-based from transcript
        objection_handling = transcript_scores.get("objection_handling", 70)

        # Talk/listen ratio: purely content-based from transcript
        talk_listen_ratio = transcript_scores.get("talk_listen_ratio", 70)

        # Calculate overall with weights
        # - Tonality & confidence: 25%
        # - Pacing & energy: 20%
        # - Objection handling: 30%
        # - Talk/listen ratio: 15%
        # - Filler words (from audio): 10%
        filler_score = audio_scores.get("filler_words", 70)

        overall = int(
            tonality * 0.25
            + pacing * 0.20
            + objection_handling * 0.30
            + talk_listen_ratio * 0.15
            + filler_score * 0.10
        )

        return {
            "tonality": tonality,
            "pacing": pacing,
            "objection_handling": objection_handling,
            "talk_listen_ratio": talk_listen_ratio,
            "overall": overall,
        }

    async def get_session_scores(self, session_id: str) -> Optional[SessionScoreResponse]:
        """
        Get existing scores for a session.

        Args:
            session_id: UUID of the training session

        Returns:
            SessionScoreResponse if scores exist, None otherwise
        """
        return await self.scoring_data.get_scores(session_id)
