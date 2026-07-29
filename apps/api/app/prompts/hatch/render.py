"""Render Hatch voice / certification prompts from centralized templates."""

from __future__ import annotations

from typing import Any

from app.prompts.loader import render_prompt

DEFAULT_CERTIFICATION_QUESTIONS = [
    "Walk me through what you would cover with a buyer in this area.",
    "How would you explain this to someone unfamiliar with your company?",
    "What should I know before making a decision?",
]

DEFAULT_BOT_BEHAVIORS = [
    "ask_follow_up_questions",
    "suggest_simplification",
    "redirect_unclear_explanations",
]


def default_opening_line() -> str:
    return (
        "Hey — thanks for making time. Before we go further, walk me through "
        "what your company does and who you help. Keep it simple."
    )


def _behavior_lines(behaviors: list[str]) -> list[str]:
    lines: list[str] = []
    if "ask_follow_up_questions" in behaviors:
        lines.append(
            "Ask at least one follow-up question when the rep's answer is thin or generic."
        )
    if "suggest_simplification" in behaviors:
        lines.append(
            "If they use jargon or buzzwords, ask them to say it again in plain language a buyer would use."
        )
    if "redirect_unclear_explanations" in behaviors:
        lines.append(
            "If they ramble or miss the point, redirect: 'Give me the one-sentence version.'"
        )
    return lines


def build_certification_voice_instructions(
    assessment_payload: dict[str, Any],
    lesson_digest: str,
) -> str:
    """Extra system instructions appended to hatch_curriculum_digest for module assessment."""
    questions: list[str] = []
    raw_q = assessment_payload.get("certificationQuestions")
    if isinstance(raw_q, list):
        questions = [str(q).strip() for q in raw_q if str(q).strip()]
    if not questions:
        questions = list(DEFAULT_CERTIFICATION_QUESTIONS)

    behaviors = assessment_payload.get("botBehaviors") or list(DEFAULT_BOT_BEHAVIORS)
    if not isinstance(behaviors, list):
        behaviors = list(DEFAULT_BOT_BEHAVIORS)

    return render_prompt(
        "hatch/module_assessment_certification.j2",
        {
            "lesson_digest": lesson_digest or "(No lesson digest available.)",
            "questions_block": "\n".join(f"- {q}" for q in questions),
            "behaviors_block": "\n".join(f"- {b}" for b in _behavior_lines(behaviors)),
        },
    )


from hatch.module_assessment.scope_guard import skill_scope_for_title


def render_hatch_curriculum_context(
    digest: str,
    *,
    mode: str | None = None,
    module_title: str | None = None,
    max_chars: int = 4000,
) -> str:
    """Wrap hatch curriculum digest with prospect role guardrails."""
    trimmed = (digest or "").strip()[:max_chars]
    if not trimmed:
        return ""
    skill_scope = skill_scope_for_title(module_title or "") if module_title else ""
    return render_prompt(
        "hatch/hatch_curriculum_digest.j2",
        {
            "digest": trimmed,
            "mode": mode or "",
            "module_skill_scope": skill_scope or "",
        },
    )


def render_hatch_call_persona_prompt(
    *,
    persona_name: str,
    persona_role: str,
    industry: str,
    disc_type: str,
    background: str,
    objections: list[str],
    objectives: list[str],
) -> str:
    """System prompt for Hatch inline/milestone/module_practice voice personas."""
    objections_block = (
        "\n".join(f"- {obj}" for obj in objections)
        if objections
        else "- (No specific objections configured)"
    )
    objectives_block = (
        "\n".join(f"- {obj}" for obj in objectives)
        if objectives
        else "- Practice their sales skills on this call"
    )
    return render_prompt(
        "hatch/hatch_call_persona.j2",
        {
            "persona_name": persona_name,
            "persona_role": persona_role,
            "industry": industry,
            "disc_type": disc_type,
            "background": background,
            "objections_block": objections_block,
            "objectives_block": objectives_block,
        },
    )
