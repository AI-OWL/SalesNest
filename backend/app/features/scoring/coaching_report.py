"""
AI coaching report — extends session score feedback JSON (coaching_report + coaching_report_status).
Uses OpenAI gpt-4o with JSON outputs; derives voice metrics from existing score metrics when present.
"""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm.attributes import flag_modified

from app.config import settings
from app.database import get_db_session
from app.features.training.data import TrainingData
from app.models import SessionScore, TrainingSession

logger = logging.getLogger(__name__)


def _transcript_text(transcript_data: Optional[dict]) -> str:
    if not transcript_data:
        return ""
    parts = transcript_data.get("transcript") or []
    lines: List[str] = []
    for m in parts:
        if isinstance(m, dict):
            sp = m.get("speaker") or m.get("role") or "?"
            tx = m.get("text") or m.get("message") or ""
            lines.append(f"{sp}: {tx}")
        else:
            lines.append(str(m))
    return "\n".join(lines).strip()


async def _llm_json(prompt: str, max_chars: int = 12000) -> dict:
    if not settings.OPENAI_API_KEY:
        return {}
    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        resp = await client.chat.completions.create(
            model="gpt-4o",
            messages=[
                {
                    "role": "system",
                    "content": "You are a sales coaching analyst. Reply with valid JSON only, no markdown.",
                },
                {"role": "user", "content": prompt[:max_chars]},
            ],
            response_format={"type": "json_object"},
            temperature=0.4,
        )
        raw = resp.choices[0].message.content or "{}"
        return json.loads(raw)
    except Exception as e:
        logger.warning("coaching_report LLM error: %s", e)
        return {}


def _voice_from_metrics(metrics: dict) -> dict:
    audio = (metrics or {}).get("audio") or {}
    m = (audio.get("metrics") or {}) if isinstance(audio, dict) else {}
    wpm = m.get("words_per_minute") or m.get("wpm") or 0
    try:
        wpm = float(wpm)
    except (TypeError, ValueError):
        wpm = 0
    filler = m.get("filler_word_rate") or m.get("filler_rate") or 0
    try:
        filler = float(filler)
    except (TypeError, ValueError):
        filler = 0
    return {
        "wpm": {"value": round(wpm), "note": "From session audio analysis when available."},
        "filler_rate": {"value": round(filler, 2), "note": "Per minute estimate when available."},
    }


def _confidence_arc(session_meta: dict) -> dict:
    frames = (session_meta or {}).get("emotion_frames")
    if not isinstance(frames, list) or not frames:
        return {"data_available": False}
    pts = []
    for f in frames[:120]:
        if not isinstance(f, dict):
            continue
        ts = f.get("ts_ms") or f.get("t") or 0
        try:
            ts = int(ts) / 1000.0
        except (TypeError, ValueError):
            ts = 0
        pts.append(
            {
                "ts": round(ts, 1),
                "confidence": int(f.get("confidence") or f.get("conf") or 50),
                "stress": int(f.get("stress") or 30),
            }
        )
    if not pts:
        return {"data_available": False}
    return {"data_available": True, "chart_data": pts[:40]}


async def generate_and_persist_coaching_report(session_id: str, user_id: str) -> bool:
    training = TrainingData()
    session = await training.get_session_by_id(session_id)
    if not session or str(session.user_id) != str(user_id):
        logger.warning("coaching_report: session missing or wrong user %s", session_id)
        return False

    transcript_data = await training.get_session_transcript(session_id)
    transcript = _transcript_text(transcript_data)
    if not transcript or len(transcript) < 40:
        logger.warning("coaching_report: transcript too short %s", session_id)
        with get_db_session() as db:
            sc = db.query(SessionScore).filter(SessionScore.session_id == session_id).first()
            if sc:
                fb = dict(sc.feedback or {})
                fb["coaching_report_status"] = "failed"
                fb["coaching_report_error"] = "Transcript too short for coaching report"
                sc.feedback = fb
                flag_modified(sc, "feedback")
                db.commit()
        return False

    persona_name = "Buyer"
    with get_db_session() as db:
        ts = db.query(TrainingSession).filter(TrainingSession.id == session_id).first()
        meta = dict(ts.session_metadata or {}) if ts and ts.session_metadata else {}
        if ts and ts.persona_id:
            from app.models import Persona

            pr = db.query(Persona).filter(Persona.id == ts.persona_id).first()
            if pr and pr.name:
                persona_name = pr.name

        sc = db.query(SessionScore).filter(SessionScore.session_id == session_id).first()
        if not sc:
            logger.warning("coaching_report: no scores yet %s", session_id)
            return False
        fb_existing = dict(sc.feedback or {})
        metrics = fb_existing.get("metrics") or {}
        objections = fb_existing.get("objections") or {}
        strengths = sc.strengths or []
        improvements = sc.improvements or []

        fb_existing["coaching_report_status"] = "generating"
        sc.feedback = fb_existing
        flag_modified(sc, "feedback")
        db.commit()

    prev_summary = ""
    with get_db_session() as db:
        prev = (
            db.query(TrainingSession)
            .filter(
                TrainingSession.user_id == user_id,
                TrainingSession.status == "completed",
                TrainingSession.id != session_id,
            )
            .order_by(TrainingSession.completed_at.desc())
            .first()
        )
        if prev:
            psc = db.query(SessionScore).filter(SessionScore.session_id == prev.id).first()
            if psc and psc.overall_score is not None:
                prev_summary = f"Previous session overall score: {int(float(psc.overall_score))}."

    chunk = transcript[:7000]
    prompt_exec = f"""Sales call transcript with persona "{persona_name}".
{prev_summary}

Transcript:
{chunk}

Return JSON with keys:
"executive_summary": {{
  "headline": string,
  "overall_grade": string (A-F),
  "overall_score": number 0-100,
  "what_went_well": [string, string, string],
  "critical_improvement": string,
  "readiness_assessment": string
}},
"improvement_plan": {{
  "focus_areas": {{"high": [string], "medium": [string], "maintain": [string]}},
  "next_sessions": [{{"title": string, "why": string, "expected": string}}]
}}
Use concise, specific coaching language."""

    prompt_moments = f"""Transcript:
{chunk}

Return JSON with key "key_moments": array of up to 6 objects:
{{"type": "strength"|"weakness"|"missed_opportunity", "timestamp_label": string, "title": string,
 "transcript_clip": string, "what_happened": string, "why_it_matters": string, "better_approach": string or null}}"""

    prompt_phrases = f"""Transcript:
{chunk}

Return JSON with key "phrase_corrections": array of up to 6 objects:
{{"original_phrase": string, "problem": string, "improved_phrase": string, "why_better": string}}"""

    ex, km, ph = await asyncio.gather(
        _llm_json(prompt_exec),
        _llm_json(prompt_moments),
        _llm_json(prompt_phrases),
    )

    exec_block = ex.get("executive_summary") or ex
    improvement_plan = ex.get("improvement_plan") or {}
    key_moments = km.get("key_moments") if isinstance(km.get("key_moments"), list) else []
    phrase_corrections = (
        ph.get("phrase_corrections") if isinstance(ph.get("phrase_corrections"), list) else []
    )

    report: Dict[str, Any] = {
        "executive_summary": exec_block if isinstance(exec_block, dict) else {},
        "voice_metrics": _voice_from_metrics(metrics),
        "confidence_arc": _confidence_arc(meta),
        "skill_scores": {
            "note": "Mirrors session score dimensions from main scorecard.",
            "from_session_scores": True,
        },
        "key_moments": key_moments[:8],
        "objection_analysis": objections,
        "vs_previous": {"has_comparison": bool(prev_summary), "summary": prev_summary or None},
        "improvement_plan": (
            improvement_plan
            if isinstance(improvement_plan, dict)
            else {"next_sessions": [], "focus_areas": {}}
        ),
        "phrase_corrections": phrase_corrections[:8],
        "coaching_highlights": {
            "strengths": strengths[:5],
            "improvements": improvements[:5],
        },
        "full_transcript": transcript,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

    with get_db_session() as db:
        sc = db.query(SessionScore).filter(SessionScore.session_id == session_id).first()
        if not sc:
            return False
        fb = dict(sc.feedback or {})
        fb["coaching_report"] = report
        fb["coaching_report_status"] = "ready"
        if "coaching_report_error" in fb:
            del fb["coaching_report_error"]
        sc.feedback = fb
        flag_modified(sc, "feedback")
        db.commit()

    try:
        from uuid import UUID

        from app.features.notifications.routes import push_notification

        with get_db_session() as dbn:
            push_notification(
                dbn,
                UUID(str(user_id)),
                notif_type="system",
                title="Your performance report is ready",
                body="Open the session report for AI coaching insights.",
                action_url=f"/sessions/{session_id}/report",
                action_label="View report",
            )
    except Exception as e:
        logger.debug("notification after report: %s", e)

    return True
