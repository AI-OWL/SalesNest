"""Fire-and-forget report card generation after voice sessions."""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Optional

from starlette.concurrency import run_in_threadpool

logger = logging.getLogger(__name__)

# Avoid duplicate concurrent generators for the same session (GET retries, WS + HTTP).
_report_card_inflight: set[str] = set()


def clear_report_card_inflight(session_id: str) -> None:
    """Allow a new background generation (e.g. after user-triggered regenerate)."""
    _report_card_inflight.discard(str(session_id).strip())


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
        get_session_score_snapshot_sync,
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

        if str(getattr(session_dto, "status", "") or "").lower() == "abandoned":
            logger.info("report_card: skip abandoned session_id=%s", session_id)
            return

        from app.features.scoring.gradeability import evaluation_status_from_session

        stamped = evaluation_status_from_session(session_dto)
        if stamped in ("incomplete", "evaluation_unavailable"):
            logger.info("report_card: skip %s session_id=%s", stamped, session_id)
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

        from app.features.scoring.gradeability import assess_gradeability

        duration_seconds = int(
            getattr(session_dto, "duration_seconds", None)
            or getattr(session_dto, "duration", None)
            or 0
        )
        gate = assess_gradeability(
            transcript or [],
            duration_seconds,
            session_metadata=meta if isinstance(meta, dict) else {},
        )
        if not gate.is_gradeable:
            logger.info(
                "report_card: skip not gradeable session_id=%s status=%s reason=%s",
                session_id,
                gate.status,
                gate.reason,
            )
            return

        if isinstance(meta, dict) and meta.get("mode") == "uploaded_call":
            persona_name = meta.get("prospect_name") or meta.get("persona_name") or "Customer"
        else:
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

        fresh_owner = await run_in_threadpool(get_training_session_owner_sync, session_id)
        full_meta = dict(meta)
        if fresh_owner:
            full_meta = {**dict(fresh_owner[1] or {}), **full_meta}
        score_snap = await run_in_threadpool(get_session_score_snapshot_sync, session_id)
        emotion_timeline = full_meta.get("emotion_timeline") or []

        generator = ReportCardGenerator.from_settings()

        async def _run_generator() -> Any:
            return await generator.generate(
                session_id=session_id,
                transcript=transcript,
                session_metadata={
                    "scenario_title": scenario_title,
                    "persona_name": persona_name,
                    "difficulty": str(difficulty),
                    "duration_seconds": duration_seconds,
                    "call_direction": full_meta.get("call_direction"),
                    "training_case": full_meta.get("training_case"),
                    "scenario_title_detail": full_meta.get("title"),
                },
                previous_score=prev,
                frustration_summary=frustration_summary,
                emotion_timeline=emotion_timeline if isinstance(emotion_timeline, list) else [],
                session_scores=score_snap or {},
            )

        try:
            report = await _run_generator()
        except Exception as exc:
            logger.warning("report_card: first attempt failed (%s), retrying once", exc)
            await asyncio.sleep(0.8)
            try:
                report = await _run_generator()
            except Exception as exc2:
                logger.warning(
                    "report_card: LLM path failed (%s) — withholding fabricated heuristic",
                    exc2,
                )
                report = None
        if report is None:
            # Spec: never invent strengths/scores when evaluation cannot be trusted.
            from app.features.training.data import TrainingData as _TD

            await run_in_threadpool(
                _TD.merge_session_metadata,
                session_id,
                {
                    "evaluation_status": "evaluation_unavailable",
                    "overall_score_suppressed": True,
                    "gradeability": {
                        "status": "evaluation_unavailable",
                        "reason": "report_card_llm_failure",
                    },
                },
            )
            return

        # Anchor report card overall score to SessionScore whenever available so
        # Results, Teams, Leaderboards, and Analytics always show the exact same score.
        latest_snap = await run_in_threadpool(get_session_score_snapshot_sync, session_id)
        snap = latest_snap or score_snap
        if snap and snap.get("overall") is not None:
            anchored = max(0, min(100, int(round(float(snap["overall"])))))
            report.overall_score = anchored
            report.overall_grade = _score_to_grade_static(anchored)

        await run_in_threadpool(save_report_card_sync, report, user_id)
    except Exception:
        logger.exception("report_card background failed session_id=%s", session_id)


def build_minimal_report_card(
    *,
    session_id: str,
    transcript: list[dict],
    scenario_title: str,
    persona_name: str,
    difficulty: str,
    duration_seconds: int,
    previous_score: Optional[int],
    frustration_summary: Optional[dict] = None,
    score_snapshot: Optional[dict[str, Any]] = None,
):
    from datetime import datetime, timezone

    from app.features.feedback.feedback_dataclasses import PerformanceMetric, ReportCard
    from app.features.feedback.services.report_card_generator import (
        ReportCardGenerator,
        _score_to_grade_static,
    )

    rg = ReportCardGenerator.from_settings()
    behavioral = rg._compute_behavioral_stats(transcript)  # noqa: SLF001
    trust = rg._compute_trust_arc(transcript, None)  # noqa: SLF001
    snap = score_snapshot if isinstance(score_snapshot, dict) else {}

    def _i(v: Any, default: int = 55) -> int:
        try:
            return max(0, min(100, int(round(float(v)))))
        except (TypeError, ValueError):
            return default

    if snap:
        ton = _i(snap.get("tonality"))
        pac = _i(snap.get("pacing"))
        obj = _i(snap.get("objection_handling"))
        tlr = _i(snap.get("talk_listen_ratio"))
        ov = _i(snap.get("overall"), 56)
        metrics = [
            PerformanceMetric(
                label="Tonality & presence",
                score=ton,
                grade=_score_to_grade_static(ton),
                insight="From your practice rubric — warmth and confidence in how you sounded.",
            ),
            PerformanceMetric(
                label="Pacing & energy",
                score=pac,
                grade=_score_to_grade_static(pac),
                insight="From your practice rubric — speed and momentum of your delivery.",
            ),
            PerformanceMetric(
                label="Objection handling",
                score=obj,
                grade=_score_to_grade_static(obj),
                insight="From your practice rubric — how you worked through pushback.",
            ),
            PerformanceMetric(
                label="Talk / listen balance",
                score=tlr,
                grade=_score_to_grade_static(tlr),
                insight="From your practice rubric — airtime vs. letting the prospect speak.",
            ),
        ]
        overall = ov
        grade = _score_to_grade_static(overall)
        summary = (
            "This report combines your **practice rubric scores** with transcript stats. "
            "Use the growth plan and skill rows below to spot what to rehearse next."
        )
        headline = "Practice debrief (rubric + transcript)"
    else:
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
        summary = (
            "We saved your call. Rubric scores were not available yet — open this report again "
            "after scoring completes, or use **Regenerate full AI report** from the training hub."
        )
        headline = "Session logged — keep going"

    highlights: list = []
    if frustration_summary:
        highlights = rg._frustration_to_highlights(frustration_summary)  # noqa: SLF001
        # Keep report-card overall anchored to SessionScore when score_snap exists
        # so Teams, Leaderboards, and Results never show conflicting scores.
        if not (score_snap and score_snap.get("overall") is not None):
            fh = rg._score_frustration_handling(frustration_summary)  # noqa: SLF001
            overall = int(round(overall * 0.80 + fh * 0.20))
            overall = max(0, min(100, overall))
            grade = _score_to_grade_static(overall)
    delta = (overall - previous_score) if previous_score is not None else None

    growth_insights = rg._heuristic_growth_insights(  # noqa: SLF001
        metrics=metrics,
        behavioral_stats=behavioral,
        meta={
            "scenario_title": scenario_title,
            "persona_name": persona_name,
            "difficulty": difficulty,
        },
        summary_paragraph=summary,
        frustration_summary=frustration_summary,
    )

    coaching = [m.insight for m in sorted(metrics, key=lambda m: m.score)[:3] if m.insight]
    if not coaching:
        coaching = ["Ask one more discovery question before pitching."]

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
        headline=headline,
        summary_paragraph=summary,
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
        priority_coaching_points=coaching,
        growth_insights=growth_insights,
    )


def build_report_snapshot_sync(session_id: str) -> dict | None:
    """
    Fast report payload when the persisted LLM row is not ready yet (same JSON shape as GET /report-card).
    Uses transcript heuristics + session_scores.overall when available — no long polling required.
    """
    from app.features.feedback.feedback_dataclasses import (
        PerformanceMetric,
        report_card_to_api_dict,
    )
    from app.features.feedback.repository import (
        fetch_session_score_overall_sync,
        fetch_session_transcript_raw_sync,
        get_previous_overall_score_sync,
        get_training_session_duration_sync,
        get_training_session_owner_sync,
    )
    from app.features.feedback.services.report_card_generator import _score_to_grade_static
    from app.features.feedback.transcript_util import normalize_transcript_for_generator
    from app.features.training.frustration_persist import fetch_frustration_summary_sync

    owner = get_training_session_owner_sync(session_id)
    if not owner:
        return None
    user_id, meta = owner
    if not isinstance(meta, dict):
        meta = {}

    raw = fetch_session_transcript_raw_sync(session_id)
    transcript = normalize_transcript_for_generator(raw or {})

    scenario_title = str(meta.get("scenario_title") or meta.get("title") or "Voice training")
    persona_name = str(meta.get("persona_name") or "AI Persona")
    difficulty = str(meta.get("difficulty") or meta.get("scenario_difficulty") or "medium")
    d = get_training_session_duration_sync(session_id)
    duration_seconds = int(d or 0)

    prev = get_previous_overall_score_sync(user_id, session_id)
    frustration_summary = fetch_frustration_summary_sync(session_id)
    rubric_overall = fetch_session_score_overall_sync(session_id)

    fr_for_minimal = None if rubric_overall is not None else frustration_summary

    card = build_minimal_report_card(
        session_id=session_id,
        transcript=transcript,
        scenario_title=scenario_title,
        persona_name=persona_name,
        difficulty=difficulty,
        duration_seconds=duration_seconds,
        previous_score=prev,
        frustration_summary=fr_for_minimal,
    )

    if rubric_overall is not None:
        grade = _score_to_grade_static(rubric_overall)
        delta = (rubric_overall - prev) if prev is not None else None
        card.overall_score = rubric_overall
        card.overall_grade = grade
        card.headline = "Your practice score"
        card.summary_paragraph = (
            "Scores reflect your practice rubric. A fuller AI narrative and coaching moments "
            "will replace or augment this view when generation completes."
        )
        card.metrics = [
            PerformanceMetric(
                label="Overall performance",
                score=rubric_overall,
                grade=grade,
                insight="Based on your practice session rubric (tonality, pacing, objections, balance).",
            )
        ]
        card.score_delta = delta

    payload = report_card_to_api_dict(card)
    payload["full_report_pending"] = True
    payload["report_source"] = "snapshot"
    return payload
