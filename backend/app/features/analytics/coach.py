"""LLM-backed micro-insights with in-process TTL caches (no new dependencies)."""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy.orm import joinedload

from app.core.ttl_cache import TTLCache
from app.database import get_db_session
from app.features.hatch_ai.llm import openai_chat_text
from app.models.profiles import Profile
from app.models.session_transcripts import SessionTranscript
from app.models.training_sessions import TrainingSession

logger = logging.getLogger(__name__)

_prep_cache: TTLCache[Dict[str, str]] = TTLCache(ttl_seconds=3600)
_micro_cache: TTLCache[str] = TTLCache(ttl_seconds=86_400)
_peer_cache: TTLCache[Dict[str, Any]] = TTLCache(ttl_seconds=3600)


def _avg_recent_scores(user_id: UUID, limit: int = 6) -> Tuple[List[float], Optional[str]]:
    with get_db_session() as db:
        rows = (
            db.query(TrainingSession)
            .options(joinedload(TrainingSession.scores))
            .filter(TrainingSession.user_id == user_id)
            .order_by(TrainingSession.started_at.desc())
            .limit(limit)
            .all()
        )
        vals: List[float] = []
        weakest = None
        dim_scores: Dict[str, List[float]] = {
            "tonality": [],
            "pacing": [],
            "objection_handling": [],
            "talk_listen_ratio": [],
        }
        for r in rows:
            sc = r.scores
            if not sc:
                continue
            if sc.overall_score is not None:
                vals.append(float(sc.overall_score))
            if sc.tonality_score is not None:
                dim_scores["tonality"].append(float(sc.tonality_score))
            if sc.pacing_score is not None:
                dim_scores["pacing"].append(float(sc.pacing_score))
            if sc.objection_handling_score is not None:
                dim_scores["objection_handling"].append(float(sc.objection_handling_score))
            if sc.talk_listen_ratio is not None:
                dim_scores["talk_listen_ratio"].append(float(sc.talk_listen_ratio))
        avgs = {k: sum(v) / len(v) for k, v in dim_scores.items() if v}
        if avgs:
            weakest = min(avgs, key=lambda x: avgs[x])
        return vals, weakest


async def build_session_prep_note(
    user_id: str,
    scenario_title: Optional[str] = None,
) -> Dict[str, str]:
    try:
        uid = UUID(user_id)
    except ValueError:
        return {
            "note": "Warm up with a clear goal for this call, then listen more than you talk in the first minute."
        }
    day = date.today().isoformat()
    key = f"{user_id}:{day}:{scenario_title or ''}"
    hit = _prep_cache.get(key)
    if hit:
        return hit

    scores, weak = _avg_recent_scores(uid)
    avg = round(sum(scores) / len(scores), 1) if scores else None
    prompt = (
        f"Recent practice overall scores (newest first): {scores[:5]}. "
        f"Weakest dimension hint: {weak or 'unknown'}. "
        f"Upcoming scenario: {scenario_title or 'practice call'}.\n"
        "Write ONE short coach paragraph (max 3 sentences) for what to focus on before they press Start. "
        "Direct, friendly. No markdown."
    )
    try:
        note = await openai_chat_text(
            "You are a concise sales coach.",
            prompt,
            temperature=0.5,
        )
    except Exception as e:
        logger.warning("session_prep.llm_failed", error=str(e))
        note = "Start with a crisp purpose statement, ask one open question, then pause."

    out = {"note": note.strip()[:1200]}
    _prep_cache.set(key, out)
    return out


async def build_session_micro_insight(session_id: str, owner_user_id: str) -> str:
    key = f"{session_id}"
    hit = _micro_cache.get(key)
    if hit:
        return hit

    try:
        sid = UUID(session_id)
        uid = UUID(owner_user_id)
    except ValueError:
        return "Solid effort — review your pacing and plan one sharper follow-up question for next time."

    with get_db_session() as db:
        ts = (
            db.query(TrainingSession)
            .options(joinedload(TrainingSession.scores))
            .filter(TrainingSession.id == sid)
            .first()
        )
        if not ts or str(ts.user_id).lower() != str(uid).lower():
            return "Session not found."

        lines = (
            db.query(SessionTranscript)
            .filter(SessionTranscript.session_id == sid)
            .order_by(SessionTranscript.timestamp.asc())
            .limit(80)
            .all()
        )
        sc = ts.scores
        score_bits = ""
        if sc:
            score_bits = (
                f"Overall {sc.overall_score or 'n/a'}; "
                f"objection {sc.objection_handling_score or 'n/a'}; "
                f"tonality {sc.tonality_score or 'n/a'}."
            )

    transcript_txt = "\n".join(f"{m.speaker}: {(m.message or '')[:400]}" for m in lines[-40:])
    transcript_txt = transcript_txt[:12_000]

    user_prompt = f"""Scores: {score_bits}
Transcript (truncated):
{transcript_txt}

Write EXACTLY two sentences: (1) best moment or strength, (2) one specific improvement for next call. No markdown."""

    try:
        text = await openai_chat_text(
            "You are a direct sales coach.",
            user_prompt,
            temperature=0.45,
        )
    except Exception as e:
        logger.warning("micro_insight.llm_failed", error=str(e))
        text = (
            "You stayed engaged throughout — tighten your close with a clear next step next time."
        )

    text = text.strip()[:800]
    _micro_cache.set(key, text)
    return text


def _user_org(user_id: str) -> Optional[UUID]:
    try:
        uid = UUID(user_id)
    except ValueError:
        return None
    with get_db_session() as db:
        p = db.query(Profile).filter(Profile.id == uid).first()
        return p.organization_id if p else None


def _rep_summary_30d(user_id: str) -> Dict[str, Any]:
    try:
        uid = UUID(user_id)
    except ValueError:
        return {}
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    with get_db_session() as db:
        q = (
            db.query(TrainingSession)
            .options(joinedload(TrainingSession.scores))
            .filter(TrainingSession.user_id == uid)
            .filter(TrainingSession.started_at >= cutoff)
        )
        rows = q.all()
        mins = 0
        scores: List[float] = []
        for r in rows:
            d = r.duration_seconds or 0
            if d > 0:
                mins += max(1, int(round(d / 60)))
            if r.scores and r.scores.overall_score is not None:
                scores.append(float(r.scores.overall_score))
    return {
        "sessions": len(rows),
        "minutes": mins,
        "avg_score": round(sum(scores) / len(scores), 1) if scores else None,
    }


async def build_peer_comparison(me_user_id: str, peer_user_id: str) -> Dict[str, Any]:
    day = date.today().isoformat()
    key = f"{me_user_id}:{peer_user_id}:{day}"
    hit = _peer_cache.get(key)
    if hit:
        return hit

    org_me = _user_org(me_user_id)
    org_peer = _user_org(peer_user_id)
    if not org_me or org_me != org_peer:
        raise PermissionError("Users are not in the same organization")

    my_stats = _rep_summary_30d(me_user_id)
    peer_stats = _rep_summary_30d(peer_user_id)

    gap = {
        "sessions_delta": (peer_stats.get("sessions") or 0) - (my_stats.get("sessions") or 0),
        "avg_score_me": my_stats.get("avg_score"),
        "avg_score_peer": peer_stats.get("avg_score"),
        "minutes_me": my_stats.get("minutes"),
        "minutes_peer": peer_stats.get("minutes"),
    }

    prompt = f"""Compare two reps' practice habits (last 30 days).
Me: {my_stats}
Peer: {peer_stats}

Write 3-4 sentences of actionable advice for ME to close the gap. Mention practice volume and score gaps if relevant.
Plain text, no markdown, do not use the peer's name — say "this rep" if needed."""

    try:
        advice = await openai_chat_text(
            "You are an encouraging sales coach.", prompt, temperature=0.45
        )
    except Exception as e:
        logger.warning("peer_compare.llm_failed", error=str(e))
        advice = (
            "This rep has logged more practice time recently — add one extra short session this week "
            "and focus on your weakest score dimension from recent calls."
        )

    out: Dict[str, Any] = {
        "my_stats": my_stats,
        "peer_stats": peer_stats,
        "gap_analysis": gap,
        "ai_advice": advice.strip()[:2000],
        "specific_exercises": [
            "Run a Training Hub scenario focused on your weakest skill from recent scores.",
            "Record yourself for 60 seconds on your opening, then retry with a shorter hook.",
        ],
    }
    _peer_cache.set(key, out)
    return out
