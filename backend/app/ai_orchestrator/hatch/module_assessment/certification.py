"""Company DNA voice certification instructions for the realtime prospect."""

from __future__ import annotations

from typing import Any, Dict, List


def build_certification_voice_instructions(
    assessment_payload: Dict[str, Any],
    lesson_digest: str,
) -> str:
    """Extra system instructions appended to hatch_curriculum_digest for module assessment."""
    questions: List[str] = []
    raw_q = assessment_payload.get("certificationQuestions")
    if isinstance(raw_q, list):
        questions = [str(q).strip() for q in raw_q if str(q).strip()]
    if not questions:
        questions = [
            "What does your company do?",
            "How does your company help customers?",
            "What makes your company valuable?",
        ]

    behaviors = assessment_payload.get("botBehaviors") or [
        "ask_follow_up_questions",
        "suggest_simplification",
        "redirect_unclear_explanations",
    ]
    behavior_lines = []
    if "ask_follow_up_questions" in behaviors:
        behavior_lines.append(
            "Ask at least one follow-up question when the rep's answer is thin or generic."
        )
    if "suggest_simplification" in behaviors:
        behavior_lines.append(
            "If they use jargon or buzzwords, ask them to say it again in plain language a buyer would use."
        )
    if "redirect_unclear_explanations" in behaviors:
        behavior_lines.append(
            "If they ramble or miss the point, redirect: 'Give me the one-sentence version.'"
        )

    q_block = "\n".join(f"- {q}" for q in questions)
    beh_block = "\n".join(f"- {b}" for b in behavior_lines)

    return f"""COMPANY DNA CERTIFICATION (you are the buyer / certifier):

You already studied what this rep learned in the module:
{lesson_digest[:6000]}

Your job: run a short certification conversation. Cover these core questions (not necessarily in order):
{q_block}

Behaviors:
{beh_block}

Stay in character as a curious buyer. Do not coach — evaluate through dialogue.
When they finish, you may wrap with one sentence on what was clear vs unclear."""


def default_opening_line() -> str:
    return (
        "Hey — thanks for making time. Before we go further, walk me through "
        "what your company does and who you help. Keep it simple."
    )
