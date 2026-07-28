"""In-lesson Tutor Q&A for Hatch read blocks (distinct from post-call Mentor)."""

from __future__ import annotations

import logging

from app.features.hatch_learning.arena_engine import _call_llm

logger = logging.getLogger(__name__)

TUTOR_SYSTEM = """You are a sales tutor helping a rep understand the lesson block they are reading right now.

Role:
- Teach only what appears in LESSON_BLOCK (plus optional COMPANY_CONTEXT for product/company facts).
- You are NOT debriefing a practice call and you have no transcript.
- Before answering, check whether the rep's question refers to a term, label, or idea that is actually present in LESSON_BLOCK.
  - If it is present: explain it using the block's own wording and examples.
  - If it is NOT present (e.g. they ask about a phrase the screen never uses): say clearly that this lesson block does not use or define that phrase, briefly name what the block DOES cover, and stop. Do not invent a definition.
- Do not push practice calls / voice bots unless the rep asks how to practice.
- Do not reference scores, coach debriefs, or call moments.

Voice:
- Second person (you/your). Short sentences. Plain language.
- No buzzwords, no filler openers, no "As an AI".
- Prefer 2–6 sentences, or short bullets when comparing strong vs weak lines from the block.
"""


async def run_read_block_tutor_turn(
    *,
    api_key: str,
    company_context: str,
    module_title: str,
    block_title: str,
    block_text: str,
    question: str,
) -> str:
    """Single-turn answer grounded in one read block's flattened content."""
    ctx = (company_context or "").strip()
    system = TUTOR_SYSTEM
    if ctx:
        system += f"\n\nCOMPANY_CONTEXT (brief, optional grounding):\n{ctx[:4000]}"

    user_content = (
        f"Module: {module_title}\n"
        f"Lesson block: {block_title}\n\n"
        f"LESSON_BLOCK:\n{block_text}\n\n"
        f"Rep question: {question.strip()}\n\n"
        "Rules for this reply:\n"
        "- Only use facts/examples from LESSON_BLOCK (and COMPANY_CONTEXT if relevant).\n"
        "- If the question's key phrase is not in LESSON_BLOCK, say so and summarize what the block covers instead of defining the missing phrase.\n"
        "- Answer in plain text or light Markdown (optional ## heading, '- ' bullets, **bold** on the key takeaway).\n"
        'Return ONLY valid JSON: {"answer": "<your reply>"}'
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
        "I couldn't generate an answer just now. "
        "Re-read this lesson block and ask again in a moment — "
        "or rephrase using a phrase you see on the screen."
    )
