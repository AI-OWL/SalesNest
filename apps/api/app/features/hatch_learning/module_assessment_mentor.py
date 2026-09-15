"""AI mentor debrief for Hatch module voice assessments (transcript-grounded)."""

from __future__ import annotations

import logging
from typing import Any, Optional

from app.features.hatch_learning.arena_engine import _call_llm
from app.prompts.coach_voice import COACH_PERSONA, COACH_TEACHER_MOVES, COACH_VOICE_RULES

logger = logging.getLogger(__name__)


def format_voice_transcript(rows: list[Any]) -> str:
    lines: list[str] = []
    for r in rows:
        sp = (getattr(r, "speaker", None) or "").lower()
        who = "Rep" if sp == "user" else "Prospect (AI)"
        msg = (getattr(r, "message", None) or "").strip()
        if not msg:
            continue
        lines.append(f"{who}: {msg}")
    if not lines:
        return "(Transcript not available yet — the call may have just ended.)"
    return "\n".join(lines)


def resolve_session_overall_score(db: Any, session_id: Any) -> Optional[int]:
    """Call score from this session (report card, then session_scores)."""
    from app.models.session_report_cards import SessionReportCard
    from app.models.session_scores import SessionScore

    card = (
        db.query(SessionReportCard.overall_score)
        .filter(SessionReportCard.session_id == session_id)
        .first()
    )
    if card is not None and card[0] is not None:
        try:
            return int(round(float(card[0])))
        except (TypeError, ValueError):
            pass
    row = (
        db.query(SessionScore.overall_score)
        .filter(SessionScore.session_id == session_id)
        .first()
    )
    if row is not None and row[0] is not None:
        try:
            return int(round(float(row[0])))
        except (TypeError, ValueError):
            pass
    return None


async def run_module_assessment_mentor_turn(
    *,
    api_key: str,
    company_context: str,
    module_title: str,
    scenario_title: str,
    prospect_name: str,
    prospect_role: str,
    transcript_text: str,
    question: str,
    overall_score: Optional[int] = None,
) -> str:
    """Opening debrief when question is blank; otherwise answer the follow-up."""
    opening = not (question or "").strip()
    scenario_bits = f"Module: {module_title}\nScenario: {scenario_title}\nProspect: {prospect_name}"
    if prospect_role:
        scenario_bits += f" ({prospect_role})"
    if overall_score is not None:
        scenario_bits += (
            f"\nCall score for this conversation: {overall_score}/100. "
            "Tie the debrief to that score and to what actually happened on the call. "
            "Do not invent a different number."
        )
    else:
        scenario_bits += (
            "\nCall score is still processing. Do not invent a numeric score."
        )

    ctx = (company_context or "").strip()
    system_parts = [
        "You are Hatch Coach debriefing a short voice practice call with your rep.",
        COACH_PERSONA.strip(),
        "Ground every claim in the transcript when possible; if the transcript is empty or too thin, "
        "say so in one sentence and give 2-3 scenario-relevant tips without inventing call moments.",
        COACH_TEACHER_MOVES.strip(),
        COACH_VOICE_RULES.strip(),
    ]
    if ctx:
        system_parts.append(f"Company / product context (brief):\n{ctx}")
    system = "\n\n".join(system_parts)

    md_rules = (
        "The JSON field `answer` MUST be GitHub-flavored Markdown for a learner UI (headings, bullets, bold).\n"
        "Rules:\n"
        "- Use ## for section titles (e.g. ## Rapport & listening, ## What went well, ## Top improvement, "
        "## Try next time, ## Reflect on).\n"
        "- Under each ## use either a short paragraph or a bullet list with lines starting with '- '.\n"
        "- Put **bold** on the key takeaway in each section (one short phrase).\n"
        "- Keep sections scannable: at most 3 bullets per list, one sentence per bullet when possible.\n"
        "- Second person ('you'). No walls of unbroken text — always break into sections and/or bullets.\n"
        "- Sound like a manager talking to their rep, not a blog post or AI summary.\n"
    )

    if opening:
        user_content = (
            f"{scenario_bits}\n\nTranscript:\n{transcript_text}\n\n"
            "Give a concise debrief in under 220 words covering: how this call scored given the "
            "situation and what was said, rapport/listening, 1-2 strengths with brief anchors to "
            "the transcript, the single highest-leverage improvement, one tactic for the next "
            "attempt, and a short reflective question in the last section.\n\n"
            + md_rules
            + 'Return ONLY valid JSON: {"answer": "<markdown string>"}'
        )
    else:
        user_content = (
            f"{scenario_bits}\n\nTranscript:\n{transcript_text}\n\n"
            f"Rep follow-up question: {question.strip()}\n\n"
            "Answer in Markdown: optional ## heading, then 2-6 sentences and/or '- ' bullets. "
            "Use **bold** for the core recommendation.\n\n"
            + md_rules
            + 'Return ONLY valid JSON: {"answer": "<markdown string>"}'
        )

    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": user_content},
    ]
    try:
        out = await _call_llm(api_key, messages)
        ans = out.get("answer")
        if isinstance(ans, str) and ans.strip():
            return ans.strip()
    except Exception as e:
        logger.warning("module assessment mentor LLM failed: %s", e)

    return (
        "## Quick read\n"
        "Good effort on the call.\n\n"
        "## Next step\n"
        "- When you review the transcript in **Training history**, pick **one exchange** you want to sharpen — "
        "rehearse that line out loud before your next attempt.\n\n"
        "## Reflect on\n"
        "What felt like the hardest moment for you?"
    )
