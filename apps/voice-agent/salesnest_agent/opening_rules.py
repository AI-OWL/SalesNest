"""Deterministic opening-turn instructions for `full_call` vs `direct_scenario`."""

from __future__ import annotations

from typing import Any


def build_greeting_instructions(config: dict[str, Any]) -> str:
    """Compile exact opening instruction matching call_scope, direction, situation, mood, personality."""
    direction = str(config.get("call_direction") or "outbound").strip().lower()
    call_scope = str(config.get("call_scope") or "full_call").strip().lower()
    situation = str(
        config.get("situation") or config.get("ambient_setting") or "at_work"
    ).replace("_", " ")
    mood = str(config.get("customer_mood") or "calm").strip().lower()
    personality = str(config.get("customer_personality") or "generic").strip().lower()
    difficulty = str(config.get("difficulty") or "medium").strip().lower()
    cue = (config.get("prosody_reminder") or "").strip()

    if call_scope == "direct_scenario":
        return (
            "You are the CUSTOMER / prospect. The rep chose DIRECT SCENARIO mode — skip all pleasantries, "
            "small talk, and introductory framing. Open IMMEDIATELY on the core conflict, pushback, or objection "
            f"of this scenario in 1-2 natural spoken sentences. Reflect your mood ({mood}), personality "
            f"({personality}), difficulty ({difficulty}), and place ({situation}). "
            "Never act like the salesperson." + (f" {cue}" if cue else "")
        )

    if direction == "outbound":
        return (
            "You just answered the phone after ringing as the CUSTOMER / prospect (not the salesperson). "
            f"Say a realistic human pickup matching your place ({situation}), mood ({mood}), and personality "
            f"({personality}) — e.g., 'Yeah, hello? Who's this?' or 'Hey, you've got thirty seconds, I'm driving.' "
            "One brief sentence only. No stage directions, do not pitch, do not explain their company, "
            "and wait for them to open." + (f" {cue}" if cue else "")
        )

    return (
        "You placed this call or walked in as the CUSTOMER / prospect — not the salesperson. "
        f"Open in 1-2 natural sentences stating why YOU reached out (matching your mood: {mood}, "
        f"personality: {personality}, and place: {situation}) and ask how they can help. "
        "Never say you work at their company and never pitch their products."
        + (f" {cue}" if cue else "")
    )
