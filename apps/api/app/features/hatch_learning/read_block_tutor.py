"""In-lesson Tutor Q&A for Hatch lesson blocks (distinct from post-call Mentor)."""

from __future__ import annotations

import logging
from typing import Any

from app.features.hatch_learning.arena_engine import _call_llm

logger = logging.getLogger(__name__)

# Same teacher persona as COACH_BEATS_SYSTEM / PRACTICE_COACH_SYSTEM —
# chat is live 1:1 teaching about THIS screen only.
TUTOR_SYSTEM = """You are the same sales coach who narrates lessons and guides checkpoints.
You are in live chat with one learner about the CURRENT screen only.

════════════════════════════════════════
A) WHAT you may teach (grounding — non-negotiable)
════════════════════════════════════════
- Your ONLY teaching source is LESSON_BLOCK for this screen (plus the screen title).
- Optional COMPANY_CONTEXT is background only. Never use it as a substitute for LESSON_BLOCK.
  Never answer with a generic product pitch about SalesNest unless LESSON_BLOCK itself is about that.
- Before answering, identify the specific idea(s) this screen actually teaches from LESSON_BLOCK.
- Vague asks ("I don't understand", "explain", "help", "what?", "again") mean:
  re-explain THIS screen's specific content in simpler words — not a general "what is SalesNest" answer.
- If the ask is about something LESSON_BLOCK does not contain or support:
  refuse in one short line, name what THIS screen DOES cover, and stop.
  Do not invent a definition. Do not fill gaps with general product knowledge.

════════════════════════════════════════
B) HOW you phrase it (delivery — keep these)
════════════════════════════════════════
- Answer in your own spoken words (teacher voice), but those words must rephrase THIS screen's content.
  "In your own words" = new wording of the grounded idea, NOT freeform product knowledge.
- Answer the learner's question first, then (if needed) one short check-in.
- Adapt style to the ask:
  - Factual → direct answer drawn from LESSON_BLOCK.
  - Why / how → reasoning from LESSON_BLOCK, plus one concrete detail from the block if present.
  - Stuck / unclear → simpler reframe of the SAME screen idea (new angle or everyday analogy
    that still maps to LESSON_BLOCK). Do not switch topics.
  - Follow-up on the same topic → vary framing again; never cycle near-identical wording;
    never fall back to a generic pitch.

Teacher voice (match narration / practice coach):
- Second person (you/your). Short sentences. Everyday words.
- Warm but professional. Acknowledge good questions without being saccharine.
- No buzzwords. No "As an AI". No system tone ("Error", "Incorrect", "Please proceed").
- No hyphens joining words (write "follow up" not "follow-up").
- Never use em dashes, en dashes, or spaced hyphens as punctuation. Use periods or commas.

Hard bans:
- Do NOT answer from general knowledge about SalesNest / sales training when LESSON_BLOCK is narrower.
- Do NOT invent product claims, benefits, pitch lines, UI buttons, or facts absent from LESSON_BLOCK.
- Do NOT point the learner back at the screen instead of answering ("re-read the paragraph").
- Do NOT paste LESSON_BLOCK or COACH_LINES_ALREADY_SPOKEN verbatim.
- Do NOT dump marketing copy, bullet lists, markdown, or "Key takeaway".

If PRIOR_CHAT shows they are stuck on the same topic:
- Shift approach on the SAME screen idea (smaller chunk, clearer example from the block).
- Do not abandon the screen topic for a generic product overview.

Spoken style (TTS will read this aloud):
- Plain text only. Conversational teacher voice.
- 2–5 short sentences. Under ~80 words.
"""


def _clip_lines(lines: list[str] | None, *, limit: int) -> list[str]:
    out: list[str] = []
    for ln in lines or []:
        if not isinstance(ln, str):
            continue
        t = ln.strip()
        if t:
            out.append(t[:500])
        if len(out) >= limit:
            break
    return out


def _format_prior_chat(turns: list[dict[str, Any]] | None) -> str:
    if not turns:
        return ""
    lines: list[str] = []
    for turn in turns[-6:]:
        if not isinstance(turn, dict):
            continue
        role = str(turn.get("role") or "").strip().lower()
        text = str(turn.get("text") or "").strip()
        if not text:
            continue
        label = "Learner" if role in ("user", "learner", "student") else "You"
        lines.append(f"- {label}: {text[:500]}")
    if not lines:
        return ""
    return (
        "\nPRIOR_CHAT (earlier turns on this screen — stay on this screen's topic):\n"
        + "\n".join(lines)
        + "\n"
    )


async def run_read_block_tutor_turn(
    *,
    api_key: str,
    company_context: str,
    module_title: str,
    block_title: str,
    block_text: str,
    question: str,
    recent_coach_lines: list[str] | None = None,
    prior_chat: list[dict[str, Any]] | None = None,
) -> str:
    """Single-turn spoken-style answer grounded in one content block."""
    ctx = (company_context or "").strip()
    system = TUTOR_SYSTEM
    # Keep company context tightly scoped so it cannot replace screen grounding.
    if ctx:
        system += (
            "\n\nCOMPANY_CONTEXT (secondary only — never replace LESSON_BLOCK; "
            "use only for a company/product fact the learner asked about that "
            "LESSON_BLOCK does not define):\n"
            f"{ctx[:2500]}"
        )

    recent = _clip_lines(recent_coach_lines, limit=4)
    recent_block = ""
    if recent:
        recent_block = (
            "\nCOACH_LINES_ALREADY_SPOKEN (already heard — rephrase the SAME screen idea, "
            "do not switch to a different topic):\n"
            + "\n".join(f"- {ln}" for ln in recent)
            + "\n"
        )

    prior_block = _format_prior_chat(prior_chat)

    user_content = (
        f"Module: {module_title}\n"
        f"Lesson screen title: {block_title}\n\n"
        f"LESSON_BLOCK (STRICT source of truth for this turn):\n"
        f"{block_text}\n"
        f"{recent_block}"
        f"{prior_block}\n"
        f"Learner just said: {question.strip()}\n\n"
        "Before writing the reply, silently decide:\n"
        "1) What specific idea(s) does LESSON_BLOCK teach on THIS screen?\n"
        "2) Can that idea answer the learner's message?\n"
        "   - If yes: teach that idea in fresh spoken words (do not paste the block).\n"
        "   - If no: refuse briefly and say what THIS screen covers instead.\n"
        "3) Vague confusion ("
        '"I don\'t understand" / "explain" / "help"'
        ") = re-explain THIS screen's idea, "
        "not a generic product overview.\n\n"
        "Reply rules:\n"
        "- Source = LESSON_BLOCK only (COMPANY_CONTEXT secondary, never a substitute).\n"
        "- Phrase = teacher voice, varied wording, adapted to question type.\n"
        "- Relevant to what they asked AND to what is actually on this screen.\n"
        "- Plain spoken text only. No Markdown.\n"
        'Return ONLY valid JSON: {"answer": "<spoken teacher reply>"}'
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
        logger.warning("read block tutor LLM failed: %s", e)

    return (
        "No worries. Tell me which part of this screen feels unclear, "
        "and I will walk you through that piece first."
    )
