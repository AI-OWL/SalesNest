"""Sales coaching analysis for captured calls — rep-private until release."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Tuple

from app.call_capture.analysis.speaker_roles import infer_rep_speaker_labels, unique_speakers
from app.config import settings

logger = logging.getLogger(__name__)

_SYSTEM = """You are an expert sales call coach. The meeting was captured by a note-taking bot.
The SALES REP ({rep_name}) is the person we coach — all performance feedback must be about them only.

Return ONLY valid JSON with this exact shape:
{
  "meeting_summary": {
    "summary": "2-4 sentence neutral overview of the whole meeting (all participants, topics, outcome)",
    "participants": [{"name": "display name from transcript", "role": "rep|client|other"}],
    "key_topics": ["2-5 topics discussed"],
    "call_outcome": "advanced|stalled|won|lost|unclear"
  },
  "rep_coaching": {
    "headline": "One punchy coaching headline about THE REP's performance (max 120 chars)",
    "summary": "2-3 sentences on how THE REP performed — not the client",
    "overall_score": 0-100,
    "call_outcome": "advanced|stalled|won|lost|unclear",
    "strengths": ["2-4 specific wins — only things THE REP said or did"],
    "improvements": ["2-4 specific gaps for THE REP with what to do differently"],
    "dimension_scores": [
      {"key": "discovery", "label": "Discovery quality", "score": 0-100, "insight": "Did THE REP ask the right questions?"},
      {"key": "talk_listen", "label": "Talk / listen ratio", "score": 0-100, "insight": "Was THE REP talking too much or listening well?"},
      {"key": "objection_handling", "label": "Objection handling", "score": 0-100, "insight": "Did THE REP address buyer pushback?"},
      {"key": "pitch_clarity", "label": "Product pitch clarity", "score": 0-100, "insight": "Was value communicated clearly?"},
      {"key": "closing", "label": "Closing / next steps", "score": 0-100, "insight": "Was there a concrete CTA at the end?"},
      {"key": "filler_words", "label": "Filler words", "score": 0-100, "insight": "How many ums, ahs, pauses from THE REP?"}
    ],
    "key_moments": [
      {
        "type": "win|miss|tip",
        "label": "short label",
        "quote": "verbatim quote of THE REP (or buyer objection + rep reply)",
        "coaching_note": "coaching note for THE REP only"
      }
    ],
    "objection_handling": {
      "grade": "A-F",
      "notes": "2-3 sentences on THE REP's objection handling",
      "objections": [
        {
          "objection": "what the buyer said",
          "overcome": true,
          "rep_response": "how THE REP responded",
          "better_response": "improved script if needed, else null"
        }
      ]
    },
    "next_steps": ["2-4 concrete actions for THE REP before the next touch"],
    "talk_track_for_next_call": "2-3 sentences THE REP can use on the next call",
    "tactical_corrections": [
      {
        "passage": "exact line THE REP said",
        "issue": "why it hurt the deal",
        "better_approach": "what THE REP should say instead",
        "start_ms": 0
      }
    ]
  },
  "admin_coaching": {
    "headline": "Manager headline about this call (max 120 chars)",
    "summary": "2-3 sentences for the sales MANAGER reviewing {rep_name}'s call",
    "coaching_priority": "high|medium|low",
    "deal_read": "1-2 sentences on deal health and momentum",
    "manager_takeaways": ["2-4 bullets the manager should know"],
    "rep_strengths_to_reinforce": ["strengths the manager should praise in a 1:1"],
    "rep_gaps_for_1on1": ["gaps to coach {rep_name} on in the next 1:1"],
    "recommended_manager_actions": ["concrete actions for the manager"]
  }
}

Rules:
- meeting_summary is neutral and covers everyone; rep_coaching is ONLY about {rep_name} (for the rep's private view).
- admin_coaching is for the manager — focus on how to coach {rep_name}, deal context, and 1:1 priorities.
- Never coach or score the client/prospect — only the sales rep.
- Be specific. Cite real transcript moments; never invent quotes.
- Mark exactly one participant as role rep (match {rep_name}).
- overall_score reflects THE REP's performance only.
- tactical_corrections: up to 4 highest-impact lines THE REP should fix."""


def _normalize_score(raw: Any) -> int:
    try:
        score = float(raw)
    except (TypeError, ValueError):
        return 0
    if score <= 10:
        score *= 10
    return max(0, min(100, round(score)))


def _normalize_rep_coaching(raw: Dict[str, Any]) -> Dict[str, Any]:
    analysis = dict(raw)
    analysis["overall_score"] = _normalize_score(analysis.get("overall_score"))

    dims = analysis.get("dimension_scores")
    if isinstance(dims, list):
        cleaned_dims = []
        for d in dims:
            if not isinstance(d, dict):
                continue
            cleaned_dims.append({**d, "score": _normalize_score(d.get("score"))})
        analysis["dimension_scores"] = cleaned_dims

    obj = analysis.get("objection_handling")
    if isinstance(obj, dict):
        objections = obj.get("objections")
        if isinstance(objections, list):
            obj["objections"] = [o for o in objections if isinstance(o, dict)]
        analysis["objection_handling"] = obj

    moments = analysis.get("key_moments")
    if isinstance(moments, list):
        cleaned = []
        for m in moments:
            if not isinstance(m, dict):
                continue
            t = str(m.get("type") or "tip").lower()
            if t not in ("win", "miss", "tip"):
                t = "tip"
            cleaned.append({**m, "type": t})
        analysis["key_moments"] = cleaned[:6]

    for key in ("strengths", "improvements", "next_steps"):
        val = analysis.get(key)
        if isinstance(val, list):
            analysis[key] = [str(v).strip() for v in val if str(v).strip()]

    return analysis


def _normalize_meeting_summary(raw: Dict[str, Any], rep_coaching: Dict[str, Any]) -> Dict[str, Any]:
    summary = dict(raw)
    if not summary.get("summary") and rep_coaching.get("summary"):
        summary["summary"] = rep_coaching["summary"]
    if not summary.get("call_outcome") and rep_coaching.get("call_outcome"):
        summary["call_outcome"] = rep_coaching["call_outcome"]
    participants = summary.get("participants")
    if isinstance(participants, list):
        summary["participants"] = [p for p in participants if isinstance(p, dict)]
    topics = summary.get("key_topics")
    if isinstance(topics, list):
        summary["key_topics"] = [str(t).strip() for t in topics if str(t).strip()]
    return summary


def _normalize_admin_coaching(
    raw: Dict[str, Any],
    *,
    rep_name: str,
    rep_coaching: Dict[str, Any],
    meeting_summary: Dict[str, Any],
) -> Dict[str, Any]:
    admin = dict(raw)
    if not admin.get("summary"):
        admin["summary"] = (
            f"Review {rep_name}'s performance on this call. "
            f"Score: {rep_coaching.get('overall_score', '—')}/100."
        )
    if not admin.get("headline"):
        admin["headline"] = f"{rep_name} — manager review"
    priority = str(admin.get("coaching_priority") or "medium").lower()
    if priority not in ("high", "medium", "low"):
        priority = "medium"
    admin["coaching_priority"] = priority
    if not admin.get("deal_read") and meeting_summary.get("summary"):
        admin["deal_read"] = meeting_summary["summary"]
    for key in (
        "manager_takeaways",
        "rep_strengths_to_reinforce",
        "rep_gaps_for_1on1",
        "recommended_manager_actions",
    ):
        val = admin.get(key)
        if isinstance(val, list):
            admin[key] = [str(v).strip() for v in val if str(v).strip()]
        elif not admin.get(key):
            if key == "rep_strengths_to_reinforce":
                admin[key] = list(rep_coaching.get("strengths") or [])
            elif key == "rep_gaps_for_1on1":
                admin[key] = list(rep_coaching.get("improvements") or [])
            else:
                admin[key] = []
    return admin


def _merge_analysis_payload(
    raw: Dict[str, Any],
    *,
    rep_name: Optional[str],
    rep_speaker_labels: List[str],
) -> Dict[str, Any]:
    """Flatten rep_coaching to top level for backward compatibility + keep nested views."""
    rep_raw = raw.get("rep_coaching") if isinstance(raw.get("rep_coaching"), dict) else raw
    meeting_raw = raw.get("meeting_summary") if isinstance(raw.get("meeting_summary"), dict) else {}

    rep_coaching = _normalize_rep_coaching(dict(rep_raw))
    meeting_summary = _normalize_meeting_summary(meeting_raw, rep_coaching)
    admin_raw = raw.get("admin_coaching") if isinstance(raw.get("admin_coaching"), dict) else {}
    rep_display = rep_name or raw.get("rep_name") or "the sales rep"
    admin_coaching = _normalize_admin_coaching(
        admin_raw,
        rep_name=str(rep_display),
        rep_coaching=rep_coaching,
        meeting_summary=meeting_summary,
    )

    tactical = list(rep_raw.get("tactical_corrections") or raw.get("tactical_corrections") or [])

    merged = {
        **rep_coaching,
        "meeting_summary": meeting_summary,
        "rep_coaching": rep_coaching,
        "admin_coaching": admin_coaching,
        "rep_name": rep_display,
        "rep_speaker_labels": rep_speaker_labels,
    }
    merged["_tactical_corrections"] = tactical
    return merged


async def analyze_for_rep(
    corrected_transcript: List[dict],
    *,
    rep_name: Optional[str] = None,
) -> Tuple[dict, List[dict]]:
    rep_display = (rep_name or "the sales rep").strip() or "the sales rep"
    rep_speaker_labels = infer_rep_speaker_labels(corrected_transcript, rep_name=rep_name)

    if not corrected_transcript:
        empty = {
            "summary": "No transcript captured.",
            "overall_score": 0,
            "meeting_summary": {"summary": "No transcript captured.", "participants": []},
            "rep_coaching": {"summary": "No transcript captured.", "overall_score": 0},
            "rep_name": rep_display,
            "rep_speaker_labels": rep_speaker_labels,
        }
        return empty, []

    if not settings.OPENAI_API_KEY:
        analysis, tactical = _heuristic_analysis(corrected_transcript, rep_name=rep_display)
        return (
            _merge_analysis_payload(
                analysis,
                rep_name=rep_display,
                rep_speaker_labels=rep_speaker_labels,
            ),
            tactical,
        )

    from app.features.hatch_ai.llm import openai_chat_json

    speakers = ", ".join(unique_speakers(corrected_transcript)[:12])
    lines = "\n".join(
        f"[{c.get('speaker', 'unknown')}] {c.get('text', '')}" for c in corrected_transcript[:150]
    )
    system = _SYSTEM.format(rep_name=rep_display)
    user = (
        f"Sales rep to coach: {rep_display}\n"
        f"Speakers in transcript: {speakers or 'unknown'}\n\n"
        f"Transcript:\n{lines}"
    )
    try:
        result = await openai_chat_json(
            system,
            user,
            model=settings.DEFAULT_CHAT_MODEL,
            temperature=0.3,
        )
        rep_block = (
            result.get("rep_coaching") if isinstance(result.get("rep_coaching"), dict) else result
        )
        tactical = list(
            rep_block.get("tactical_corrections") or result.get("tactical_corrections") or []
        )
        payload = {
            "meeting_summary": result.get("meeting_summary") or {},
            "rep_coaching": {k: v for k, v in rep_block.items() if k != "tactical_corrections"},
            "admin_coaching": result.get("admin_coaching") or {},
            "rep_name": rep_display,
            "rep_speaker_labels": rep_speaker_labels,
        }
        return (
            _merge_analysis_payload(
                payload,
                rep_name=rep_display,
                rep_speaker_labels=rep_speaker_labels,
            ),
            tactical,
        )
    except Exception:
        logger.exception("sales analysis LLM failed")
        analysis, tactical = _heuristic_analysis(corrected_transcript, rep_name=rep_display)
        return (
            _merge_analysis_payload(
                analysis,
                rep_name=rep_display,
                rep_speaker_labels=rep_speaker_labels,
            ),
            tactical,
        )


def _heuristic_analysis(
    transcript: List[dict],
    *,
    rep_name: str,
) -> Tuple[dict, List[dict]]:
    from app.call_capture.analysis.speaker_roles import is_rep_speaker

    labels = infer_rep_speaker_labels(transcript, rep_name=rep_name)
    rep_lines = [
        c
        for c in transcript
        if is_rep_speaker(str(c.get("speaker") or ""), rep_name=rep_name, rep_speaker_labels=labels)
    ]
    buyer_lines = [
        c
        for c in transcript
        if not is_rep_speaker(
            str(c.get("speaker") or ""), rep_name=rep_name, rep_speaker_labels=labels
        )
    ]
    talk_ratio = len(rep_lines) / max(len(transcript), 1)
    discovery_hint = (
        "Ask more open-ended questions early."
        if talk_ratio > 0.55
        else "Good balance of listening and talking."
    )
    score = 62 if len(transcript) > 8 else 50
    speakers = unique_speakers(transcript)
    meeting_summary = {
        "summary": (
            f"Meeting with {len(speakers)} speaker(s) and {len(transcript)} segments recorded. "
            "Enable OPENAI_API_KEY for a full meeting summary."
        ),
        "participants": [
            {
                "name": s,
                "role": (
                    "rep"
                    if is_rep_speaker(s, rep_name=rep_name, rep_speaker_labels=labels)
                    else "client"
                ),
            }
            for s in speakers
        ],
        "key_topics": [],
        "call_outcome": "unclear",
    }
    rep_coaching = {
        "headline": f"{rep_name}: call captured — enable AI for full coaching",
        "summary": (
            f"Recorded {len(rep_lines)} turns from {rep_name} and {len(buyer_lines)} from others. "
            "Configure OPENAI_API_KEY for rep-specific coaching."
        ),
        "overall_score": score,
        "call_outcome": "unclear",
        "strengths": [f"{rep_name} completed the call and it was saved for review"],
        "improvements": ["Enable AI analysis for tactical coaching and objection breakdown"],
        "dimension_scores": [
            {
                "key": "discovery",
                "label": "Discovery quality",
                "score": 55,
                "insight": discovery_hint,
            },
            {
                "key": "talk_listen",
                "label": "Talk / listen ratio",
                "score": 72 if talk_ratio <= 0.55 else 48,
                "insight": (
                    f"{rep_name} spoke roughly {round(talk_ratio * 100)}% of the time."
                    + (
                        " Good balance."
                        if talk_ratio <= 0.55
                        else " Leave more space for the buyer."
                    )
                ),
            },
            {
                "key": "objection_handling",
                "label": "Objection handling",
                "score": 50,
                "insight": "Requires AI to score objections accurately.",
            },
            {
                "key": "pitch_clarity",
                "label": "Product pitch clarity",
                "score": 58,
                "insight": "Check whether value was tied to buyer needs.",
            },
            {
                "key": "closing",
                "label": "Closing / next steps",
                "score": 52,
                "insight": "Confirm a clear next step was agreed.",
            },
            {
                "key": "filler_words",
                "label": "Filler words",
                "score": 65,
                "insight": "Scan transcript for ums and ahs on rep lines.",
            },
        ],
        "key_moments": [],
        "objection_handling": {"grade": "C", "notes": "Heuristic preview only.", "objections": []},
        "next_steps": ["Review your lines in the transcript and note one thing to improve"],
        "talk_track_for_next_call": "",
    }
    admin_coaching = {
        "headline": f"Manager review — {rep_name}",
        "summary": f"Call captured for {rep_name}. Enable OPENAI_API_KEY for manager coaching brief.",
        "coaching_priority": "medium",
        "deal_read": meeting_summary["summary"],
        "manager_takeaways": [f"Review {rep_name}'s talk ratio and discovery questions"],
        "rep_strengths_to_reinforce": rep_coaching["strengths"],
        "rep_gaps_for_1on1": rep_coaching["improvements"],
        "recommended_manager_actions": ["Schedule a 1:1 to review this call recording"],
    }
    return {
        "meeting_summary": meeting_summary,
        "rep_coaching": rep_coaching,
        "admin_coaching": admin_coaching,
    }, []
