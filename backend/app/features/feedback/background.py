"""Fire-and-forget report card generation after voice sessions."""

from __future__ import annotations

import asyncio
import logging

from starlette.concurrency import run_in_threadpool

logger = logging.getLogger(__name__)

# Avoid duplicate concurrent generators for the same session (GET retries, WS + HTTP).
_report_card_inflight: set[str] = set()


def schedule_report_card_generation(session_id: str) -> None:
    """Schedule async generation on the running event loop (call from async WS handler)."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        logger.warning("report_card: no running loop, skip schedule for %s", session_id)
        return
    sid = str(session_id).strip()
    if sid in _report_card_inflight:
        return
    _report_card_inflight.add(sid)

    async def _run() -> None:
        try:
            await generate_report_card_background(sid)
        finally:
            _report_card_inflight.discard(sid)

    loop.create_task(_run())


async def generate_report_card_background(session_id: str) -> None:
    """Build and persist a report card after transcript rows are visible in the DB."""

    from app.features.feedback.repository import (
        fetch_report_card_sync,
        get_previous_overall_score_sync,
        get_training_session_owner_sync,
        save_report_card_sync,
    )
    from app.features.feedback.services.report_card_generator import ReportCardGenerator
    from app.features.feedback.transcript_util import normalize_transcript_for_generator
    from app.features.training.data import TrainingData
    from app.features.training.frustration_persist import fetch_frustration_summary_sync

    try:
        existing = await run_in_threadpool(fetch_report_card_sync, session_id)
        if existing:
            return

        owner = await run_in_threadpool(get_training_session_owner_sync, session_id)
        if not owner:
            logger.warning("report_card: session not found %s", session_id)
            return
        user_id, meta = owner

        data = TrainingData()
        session_dto = await data.get_session_by_id(session_id)
        if not session_dto:
            logger.warning("report_card: session dto missing %s", session_id)
            return

        # Transcript commit from the voice WS may lag this task by a few ms; retry briefly
        # so we don't generate from an empty transcript while the user is still on the feedback form.
        raw = None
        transcript: list = []
        for _ in range(24):
            raw = await data.get_session_transcript(session_id)
            transcript = normalize_transcript_for_generator(raw)
            if transcript:
                break
            await asyncio.sleep(0.2)
        else:
            if not transcript:
                logger.warning(
                    "report_card: transcript still empty after retries session_id=%s", session_id
                )

        persona_name = session_dto.persona_name or meta.get("persona_name") or "AI Persona"
        scenario_title = (
            (meta.get("scenario_title") if isinstance(meta, dict) else None)
            or (meta.get("title") if isinstance(meta, dict) else None)
            or "Voice training"
        )
        difficulty = (
            (meta.get("difficulty") if isinstance(meta, dict) else None)
            or (meta.get("scenario_difficulty") if isinstance(meta, dict) else None)
            or "medium"
        )
        duration_seconds = int(session_dto.duration_seconds or session_dto.duration or 0)

        prev = await run_in_threadpool(get_previous_overall_score_sync, user_id, session_id)
        frustration_summary = await run_in_threadpool(fetch_frustration_summary_sync, session_id)

        generator = ReportCardGenerator.from_settings()
        try:
            report = await generator.generate(
                session_id=session_id,
                transcript=transcript,
                session_metadata={
                    "scenario_title": scenario_title,
                    "persona_name": persona_name,
                    "difficulty": str(difficulty),
                    "duration_seconds": duration_seconds,
                },
                previous_score=prev,
                frustration_summary=frustration_summary,
            )
        except Exception as exc:
            logger.warning("report_card: LLM path failed (%s), using heuristic report", exc)
            report = await _minimal_report_no_llm(
                session_id=session_id,
                transcript=transcript,
                scenario_title=str(scenario_title),
                persona_name=str(persona_name),
                difficulty=str(difficulty),
                duration_seconds=duration_seconds,
                previous_score=prev,
                frustration_summary=frustration_summary,
            )

        await run_in_threadpool(save_report_card_sync, report, user_id)
    except Exception:
        logger.exception("report_card background failed session_id=%s", session_id)


async def _minimal_report_no_llm(
    *,
    session_id: str,
    transcript: list[dict],
    scenario_title: str,
    persona_name: str,
    difficulty: str,
    duration_seconds: int,
    previous_score: int | None,
    frustration_summary: dict | None = None,
):
    from datetime import datetime, timezone

    from app.features.feedback.feedback_dataclasses import (
        GrowthInsights,
        PerformanceMetric,
        ReportCard,
    )
    from app.features.feedback.services.report_card_generator import (
        ReportCardGenerator,
        _score_to_grade_static,
        skill_radar_from_performance_metrics,
    )

    rg = ReportCardGenerator.from_settings()
    behavioral = rg._compute_behavioral_stats(transcript)  # noqa: SLF001
    trust = rg._compute_trust_arc(transcript, None)  # noqa: SLF001
    metrics = [
        PerformanceMetric(
            label="Overall impression",
            score=58,
            grade="C+",
            insight="Continue practicing — longer transcripts unlock richer coaching.",
        )
    ]
    overall = 58
    grade = "C+"
    highlights: list = []
    if frustration_summary:
        highlights = rg._frustration_to_highlights(frustration_summary)  # noqa: SLF001
        fh = rg._score_frustration_handling(frustration_summary)  # noqa: SLF001
        overall = int(round(overall * 0.80 + fh * 0.20))
        overall = max(0, min(100, overall))
        grade = _score_to_grade_static(overall)
    delta = (overall - previous_score) if previous_score is not None else None
    return ReportCard(
        session_id=session_id,
        generated_at=datetime.now(timezone.utc),
        scenario_title=scenario_title,
        persona_name=persona_name,
        difficulty=difficulty,
        duration_seconds=duration_seconds,
        total_turns=len([t for t in transcript if t.get("role") == "user"]),
        overall_score=overall,
        overall_grade=grade,
        headline="Session logged — keep going",
        summary_paragraph=(
            "We saved your call. Once scoring services are fully available, "
            "you will see deeper metrics here. Run another session to build momentum."
        ),
        metrics=metrics,
        highlights=highlights,
        talk_listen_ratio=float(behavioral["talk_listen_ratio"]),
        average_response_time_seconds=float(behavioral["avg_response_time"]),
        filler_word_count=int(behavioral["filler_count"]),
        questions_asked=int(behavioral["questions_asked"]),
        persona_trust_arc=trust,
        transcript_corrections=[],
        previous_score=previous_score,
        score_delta=delta,
        priority_coaching_points=["Ask one more discovery question before pitching."],
        growth_insights=GrowthInsights(
            skill_radar=skill_radar_from_performance_metrics(
                metrics,
                default_score=55,
                default_insight="Limited transcript; run a longer call for more precise coaching.",
            ),
            focus_areas=[
                "Run another session when the AI service is available for full delivery analysis and focus areas.",
            ],
            growth_narrative=(
                "This report was saved without the full OpenAI coaching pass. "
                "Skill radar scores below are estimated from available metrics; when generation succeeds, "
                "you will also see delivery insights inferred from your words and ordered focus areas."
            ),
        ),
    )
