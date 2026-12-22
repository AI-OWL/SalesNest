"""
Scoring Engine

Business logic for analyzing sessions and generating scores.
Combines transcript analysis with audio analysis for comprehensive grading.
"""

from typing import Any, Dict, Optional

from starlette.concurrency import run_in_threadpool

from app.ai.audio_analyzer import AudioAnalyzer
from app.ai.transcript_analyzer import TranscriptAnalyzer
from app.features.personas.engine import PersonaEngine
from app.features.storage import StorageEngine
from app.features.training.data import TrainingData

from .data import ScoringData
from .dto import SessionScoreResponse
from .normalization import coerce_dimension_to_0_100, sanitize_audio_scores, sanitize_score_dict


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

    @staticmethod
    def _hatch_assessment_scoring_context(session: Any) -> str:
        meta = getattr(session, "metadata", None)
        if not isinstance(meta, dict):
            return ""
        if meta.get("mode") != "hatch_module_assessment":
            return ""
        parts: list[str] = []
        title = str(meta.get("scenario_title") or "").strip()
        if title:
            parts.append(f"Scenario title: {title}")
        brief = str(meta.get("scenario_brief") or "").strip()
        if brief:
            parts.append(f"Situation given to the trainee:\n{brief}")
        digest = str(meta.get("hatch_curriculum_digest") or "").strip()
        if digest:
            parts.append(digest)
        passing = meta.get("capstone_passing_score")
        if passing is not None:
            parts.append(
                f"Passing score for this certification is {passing}/100. "
                "Score the call against this situation and the module skills, not a generic sales checklist. "
                "If they ignore the scenario, skip the objectives, or invent facts, that must lower the score."
            )
        questions = meta.get("certification_questions")
        if isinstance(questions, list) and questions:
            lines = []
            for q in questions[:12]:
                if isinstance(q, str) and q.strip():
                    lines.append(f"- {q.strip()}")
                elif isinstance(q, dict):
                    text = str(q.get("prompt") or q.get("question") or "").strip()
                    if text:
                        lines.append(f"- {text}")
            if lines:
                parts.append(
                    "Listen for how they handled these certification prompts:\n" + "\n".join(lines)
                )
        return "\n\n".join(parts)

    @staticmethod
    def _uploaded_call_scoring_context(session: Any) -> str:
        meta = getattr(session, "metadata", None)
        if not isinstance(meta, dict) or meta.get("mode") != "uploaded_call":
            return ""
        title = str(meta.get("scenario_title") or "Uploaded call").strip()
        customer = str(meta.get("prospect_name") or "the customer").strip()
        return (
            f"This is a real customer call the rep uploaded ({title}). "
            f"The buyer is {customer}, a real person, not a practice bot. "
            "There is no audio, so judge tonality and pacing from wording, questions, and turn length. "
            "Read the transcript from the first turn through the last turn. "
            "Quote only lines that appear in the transcript. "
            "Score the sales rep with the same dimensions used after a Hatch practice call. "
            "what_happened must follow the call in order. "
            "better_approach must be the line the rep should have spoken."
        )

    @staticmethod
    async def _uploaded_call_rag_context(session_id: str, session: Any, transcript: list) -> str:
        meta = getattr(session, "metadata", None)
        if not isinstance(meta, dict) or meta.get("mode") != "uploaded_call":
            return ""
        lines: list[str] = []
        for entry in transcript:
            if not isinstance(entry, dict):
                continue
            role = entry.get("role") or ""
            speaker = "Sales Rep" if role == "user" else "Buyer"
            content = str(entry.get("content") or entry.get("text") or "").strip()
            if content:
                lines.append(f"{speaker}: {content}")
        plain = "\n".join(lines)
        org = meta.get("organization_id")
        org_id = str(org).strip() if org else None
        try:
            from app.features.training.transcript_rag import (
                index_call_transcript,
                retrieve_call_context,
            )

            await index_call_transcript(session_id, plain, organization_id=org_id)
            return await retrieve_call_context(session_id, organization_id=org_id)
        except Exception:
            return ""

    async def score_session(
        self, session_id: str, *, force: bool = False
    ) -> Optional[SessionScoreResponse]:
        """
        Analyze a training session and generate comprehensive scores.

        Combines transcript analysis (content, objection handling) with
        audio analysis (tonality, pace, filler words) for full grading.

        Args:
            session_id: UUID of the training session
            force: If True, delete any existing scores and re-run AI analysis.

        Returns:
            SessionScoreResponse with scores and feedback
        """
        import asyncio

        if force:
            await self.scoring_data.delete_scores(session_id)
        else:
            existing = await self.scoring_data.get_scores(session_id)
            if existing:
                return existing

        # Get session from database
        session = await self.training_data.get_session_by_id(session_id)
        if not session:
            print(f"Session {session_id} not found")
            return None

        status = str(getattr(session, "status", "") or "").lower()
        if status == "abandoned":
            print(f"Session {session_id} abandoned — skipping score")
            return None

        meta = getattr(session, "metadata", None)
        if isinstance(meta, dict) and str(meta.get("mode") or "") == "hatch_module_practice":
            print(f"Session {session_id} is hatch practice-only — skipping score")
            return None

        # Get transcript with tight retry logic (transcript may still be flushing after hang-up)
        transcript_data = None
        max_attempts = 16
        for attempt in range(max_attempts):
            # Re-check abandon — hang-up often races FE score kickoff.
            fresh = await self.training_data.get_session_by_id(session_id)
            if fresh and str(getattr(fresh, "status", "") or "").lower() == "abandoned":
                print(f"Session {session_id} abandoned during transcript wait — skipping score")
                return None
            transcript_data = await self.training_data.get_session_transcript(session_id)
            if transcript_data and transcript_data.get("transcript"):
                break
            wait = min(0.8, 0.2 * (1.25**attempt))
            print(
                f"Transcript not ready for session {session_id}, attempt {attempt + 1}/{max_attempts} (sleep {wait:.2f}s)"
            )
            await asyncio.sleep(wait)

        if not transcript_data or not transcript_data.get("transcript"):
            print(f"No transcript found for session {session_id} after retries")
            return None

        transcript = transcript_data["transcript"]

        from app.features.scoring.gradeability import assess_gradeability
        from app.features.training.voice_persona_bridge import coerce_training_session_metadata

        session_meta = coerce_training_session_metadata(session)
        duration = getattr(session, "duration_seconds", None)
        if duration is None:
            duration = getattr(session, "duration", None)
        gate = assess_gradeability(
            transcript,
            duration,
            session_metadata=session_meta,
        )
        await run_in_threadpool(TrainingData.merge_session_metadata, session_id, gate.as_metadata())
        if not gate.is_gradeable:
            print(
                f"Session {session_id} not gradeable ({gate.status}/{gate.reason}) — "
                "suppressing overall score and feedback"
            )
            return None

        # Get persona details (lead sessions should always have persona_id; fallback avoids hard 404)
        persona = None
        if session.persona_id:
            persona = await self.persona_engine.get_persona(session.persona_id)
        if not persona:
            from types import SimpleNamespace

            print(
                f"Persona missing for session {session_id}; scoring with generic customer profile"
            )
            customer_name = "Customer"
            meta = getattr(session, "metadata", None)
            if isinstance(meta, dict):
                customer_name = (
                    str(meta.get("prospect_name") or customer_name).strip() or "Customer"
                )
            persona = SimpleNamespace(name=customer_name, disc_type="S")

        call_outcome_note = ""
        end_reason = str(session_meta.get("call_end_reason") or "").strip().lower()
        if end_reason == "customer_hung_up_irritated":
            call_outcome_note = (
                "IMPORTANT CALL OUTCOME: The customer hung up arrogantly mid-call because the rep "
                "irritated them, pushed too hard, or failed to listen. Grade composure/tonality strictly "
                "and explicitly explain in what_happened and improvements what caused the customer to hang up."
            )
        elif end_reason == "silence_timeout":
            call_outcome_note = (
                "IMPORTANT CALL OUTCOME: The rep went silent for over 8 seconds twice and the customer "
                "checked in and hung up due to dead air. Penalize pacing strictly and coach how to keep "
                "momentum without freezing."
            )
        setup_note = ""
        from app.voice.call_setup import build_call_setup_config

        cfg = build_call_setup_config(session_meta)
        voice_id = session_meta.get("selected_voice_id")
        setup_note = (
            f"Call configuration selected by rep (setup_hash={cfg.setup_hash()}): "
            f"difficulty={cfg.difficulty}, customer_personality={cfg.customer_personality}, "
            f"customer_mood={cfg.customer_mood}, customer_gender={cfg.customer_gender}, "
            f"situation={cfg.situation}, call_scope={cfg.call_scope}, "
            f"call_direction={cfg.call_direction}"
            + (f", selected_voice_id={voice_id}" if voice_id else "")
            + ". Evaluate whether the rep actually adapted to this buyer's situation and mood "
            "(for example, keeping turns concise when driving, rushed, or at an airport, and matching tone to mood)."
        )

        extra_parts = [
            setup_note,
            call_outcome_note,
            self._hatch_assessment_scoring_context(session),
            self._uploaded_call_scoring_context(session),
            await self._uploaded_call_rag_context(session_id, session, transcript),
        ]
        extra_context = "\n\n".join(part for part in extra_parts if part)

        # 1 & 2. Analyze transcript and audio in parallel
        transcript_analysis, audio_analysis = await asyncio.gather(
            self.transcript_analyzer.analyze_transcript(
                transcript=transcript,
                persona_name=persona.name,
                persona_disc_type=persona.disc_type,
                extra_context=extra_context,
            ),
            self._analyze_session_audio(session_id, session.duration_seconds),
        )

        # Never publish heuristic/fallback scores — that invents coaching without evidence.
        if not transcript_analysis or not transcript_analysis.get("_from_api"):
            await run_in_threadpool(
                TrainingData.merge_session_metadata,
                session_id,
                {
                    "evaluation_status": "evaluation_unavailable",
                    "overall_score_suppressed": True,
                    "gradeability": {
                        "status": "evaluation_unavailable",
                        "reason": "analyzer_fallback_or_failure",
                    },
                },
            )
            print(
                f"Session {session_id} analyzer did not return evidence-backed scores — "
                "evaluation unavailable (no fabricated feedback)"
            )
            return None

        # 3. Combine scores from both analyses (always 0–100 dimensions)
        combined_scores = self._combine_scores(transcript_analysis, audio_analysis)

        # 4. Merge strengths, improvements, and next steps
        all_strengths = transcript_analysis.get("strengths", [])
        all_improvements = transcript_analysis.get("improvements", [])
        all_next_steps = transcript_analysis.get("next_steps", [])

        if audio_analysis and not audio_analysis.get("analysis_error"):
            all_strengths.extend(audio_analysis.get("vocal_strengths", []))
            all_improvements.extend(audio_analysis.get("vocal_improvements", []))

        # 5. Combine metrics
        combined_metrics = transcript_analysis.get("metrics", {})
        if audio_analysis:
            combined_metrics["audio"] = audio_analysis.get("metrics", {})
            combined_metrics["audio_scores"] = audio_analysis.get("scores", {})

        # 6. Get objection analysis (recompute totals from details — LLM often
        # leaves total_overcome=0 even when details[].overcome is true).
        from app.features.scoring.normalization import normalize_objections

        objections = normalize_objections(
            transcript_analysis.get(
                "objections", {"total_raised": 0, "total_overcome": 0, "details": []}
            )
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

        # Award XP based on the saved score (idempotent per session_id).
        # Uploaded transcripts are reviews of real calls, not live practice.
        uploaded_call = isinstance(getattr(session, "metadata", None), dict) and (
            session.metadata.get("mode") == "uploaded_call"
        )
        try:
            from app.features.gamification.engine import GamificationEngine

            award = (
                {}
                if uploaded_call
                else GamificationEngine().award_training_xp_from_score(session_id)
            )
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

        try:
            from hatch.notifications.rep_inbox import maybe_notify_scored_training_session

            from app.database import get_db_session

            overall = int(round(float(score_response.scores.overall)))
            with get_db_session() as db:
                maybe_notify_scored_training_session(
                    db,
                    session_id=session_id,
                    overall_score=overall,
                )
                db.commit()
        except Exception as e:
            print(f"[Notifications] scored-session notify failed for session {session_id}: {e}")

        try:
            from app.features.analytics.weekly_intelligence import invalidate_weekly_intel_cache

            invalidate_weekly_intel_cache(str(session.user_id))
        except Exception:
            pass

        return score_response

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
    ) -> Dict[str, Optional[int]]:
        """
        Combine transcript and audio scores into final scores.

        Strict evidence-gated rule:
        - If no objections occurred (`objection_handling` is None / `objection_handling_applicable` is False),
          `objection_handling` remains None and `overall` is strictly computed over the active dimensions.
        """
        from app.features.scoring.normalization import compute_weighted_overall

        transcript_scores = sanitize_score_dict(
            transcript_analysis.get("scores"),
            allow_none_keys=frozenset({"objection_handling"}),
        )
        metrics = transcript_analysis.get("metrics") or {}
        obj_applicable = metrics.get("objection_handling_applicable")
        raw_obj = transcript_scores.get("objection_handling")
        if obj_applicable is False or raw_obj is None:
            objection_handling: Optional[float] = None
        else:
            objection_handling = float(raw_obj)

        tonality = float(transcript_scores.get("tonality") or 50.0)
        pacing = float(transcript_scores.get("pacing") or 50.0)
        talk_listen_ratio = float(transcript_scores.get("talk_listen_ratio") or 50.0)
        filler_score: Optional[float] = None

        if audio_analysis and not audio_analysis.get("analysis_error"):
            audio_scores = sanitize_audio_scores(audio_analysis.get("scores"))
            av = audio_scores.get("vocal_confidence", tonality)
            tonality = coerce_dimension_to_0_100(av * 0.7 + tonality * 0.3)
            sp = audio_scores.get("speaking_pace", pacing)
            pacing = coerce_dimension_to_0_100(sp * 0.7 + pacing * 0.3)
            if "filler_words" in audio_scores:
                filler_score = float(audio_scores["filler_words"])

        overall = compute_weighted_overall(
            tonality=tonality,
            pacing=pacing,
            talk_listen_ratio=talk_listen_ratio,
            objection_handling=objection_handling,
            filler_words=filler_score,
        )

        return {
            "tonality": int(round(tonality)),
            "pacing": int(round(pacing)),
            "objection_handling": (
                int(round(objection_handling)) if objection_handling is not None else None
            ),
            "talk_listen_ratio": int(round(talk_listen_ratio)),
            "overall": int(round(overall)),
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
