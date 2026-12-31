"""Compose final voice system prompts — shared by human-parity and Realtime stacks."""

from __future__ import annotations

from typing import Any, Mapping, Optional

from app.prompts.hatch.render import render_hatch_curriculum_context
from app.prompts.voice.training_role_lock import (
    TRAINING_PROSPECT_ROLE_LOCK,
    client_description_context,
)


def compose_training_system_prompt(
    base_prompt: str,
    session_metadata: Optional[Mapping[str, Any]] = None,
    *,
    digest_max_chars: int = 4000,
) -> str:
    """
    Layer role lock, optional client description, call direction, and Hatch digest
    on top of any base system prompt (PromptBuilder render or voice prompt_builder).
    """
    meta = dict(session_metadata or {})
    system_prompt = (base_prompt or "").strip()

    # Role lock first AND last — long scenario/catalog backstories otherwise dilute it.
    system_prompt = f"{TRAINING_PROSPECT_ROLE_LOCK}\n\n{system_prompt}"

    custom = str(meta.get("custom_prompt") or meta.get("scenario") or "").strip()
    if custom:
        ctx = client_description_context(custom)
        if ctx:
            system_prompt = f"{system_prompt}\n\n{ctx}"

    from app.voice.training_call_direction import normalize_call_direction

    call_direction = normalize_call_direction(meta.get("call_direction"))
    if call_direction == "inbound":
        inb_reason = str(
            meta.get("inbound_reason") or meta.get("scenario_title") or meta.get("title") or ""
        ).strip()
        if inb_reason:
            system_prompt = (
                f"{system_prompt}\n\n## Why you called (inbound)\n"
                f"You initiated this contact. Consistent motive: {inb_reason}\n"
                "Open the call aligned with this motive and keep subsequent turns credible."
            )

    from app.voice.training_call_type import call_type_prompt_block

    kind = call_type_prompt_block(meta)
    if kind:
        system_prompt = f"{system_prompt}\n\n{kind}"

    digest = str(meta.get("hatch_curriculum_digest") or "").strip()
    if digest:
        block = render_hatch_curriculum_context(
            digest,
            mode=str(meta.get("mode") or ""),
            module_title=str(meta.get("module_title") or ""),
            max_chars=digest_max_chars,
        )
        if block:
            system_prompt = f"{system_prompt}\n\n{block}"

    dna_digest = str(meta.get("dna_context_digest") or "").strip()
    if dna_digest:
        system_prompt = f"{system_prompt}\n\n{dna_digest}"

    # Kia pilot hidden-vehicle profile (playground AI/custom paths; predefined may
    # already embed via ScenarioSystemPromptBuilder — skip duplicate).
    from training_hub.kia_hidden_buyer import (
        HIDDEN_BUYER_PROMPT_MARKER,
        profile_from_metadata,
        render_hidden_buyer_prompt_block,
    )

    hidden = profile_from_metadata(meta)
    if hidden and HIDDEN_BUYER_PROMPT_MARKER not in system_prompt:
        system_prompt = f"{system_prompt}\n\n{render_hidden_buyer_prompt_block(hidden)}"

    from app.llm_guardrails import ensure_voice_prompt, voice_parts_from_metadata

    objections, goals = voice_parts_from_metadata(meta)
    system_prompt = ensure_voice_prompt(
        system_prompt,
        objection_triggers=objections,
        scenario_goals=goals,
    )

    from app.voice.roleplay_guidelines import voice_block

    rules = voice_block(meta)
    if rules:
        system_prompt = f"{system_prompt}\n\n{rules}"

    system_prompt = f"{system_prompt}\n\n{TRAINING_PROSPECT_ROLE_LOCK}"
    from app.enterprise.safety_proxy import screen_text

    return screen_text(system_prompt.strip(), stage="roleplay_prompt")
