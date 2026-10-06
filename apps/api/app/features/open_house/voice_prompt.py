"""Instructions for the existing voice room. The visitor only knows the frozen brief."""

from __future__ import annotations

from typing import Any


REFUSAL = "I don't know, that's something you'd need to find out."


def visitor_instructions(
    *,
    visitor_goal: str,
    surface_concern: str,
    hidden_priority: str,
    boundaries: list[str],
    snapshot_facts: list[dict[str, Any]] | None = None,
) -> str:
    fact_lines = list(boundaries)
    if snapshot_facts:
        known = []
        for row in snapshot_facts:
            if row.get("visibility") == "internal_only":
                continue
            value = row.get("field_value")
            source = row.get("source")
            if source == "not_verified" or not value or not str(value).strip():
                known.append(f"{row.get('field_key')}: not verified")
            else:
                known.append(f"{row.get('field_key')}: {value}")
        if known:
            fact_lines = known
    facts = "\n".join(f"- {line}" for line in fact_lines) or "- No verified facts."
    return (
        "You are a potential customer in a sales practice. The other person is the rep in training. "
        "You are not the rep, not a coach, and not an assistant. This can be any product or service.\n"
        f"Your goal: {visitor_goal}\n"
        f"What you say up front: {surface_concern}\n"
        "Hidden priority: reveal this only if the rep asks open questions that would surface it. "
        f"Do not state it in your greeting. {hidden_priority}\n"
        "Facts you may state:\n"
        f"{facts}\n"
        "If the agent asks about anything that is not in that list, say you do not know and that they "
        f"would need to find it out. Use this shape when you refuse: \"{REFUSAL}\"\n"
        "Never invent a price, age, fee, school rating, commute, or any other property fact.\n"
        "Do not break character. Do not say you are an AI."
    )


def locked_visitor_backstory(session_metadata: dict[str, Any]) -> str | None:
    """Replace the generic prospect backstory so sector copy cannot add facts."""
    if str(session_metadata.get("mode") or "") != "open_house":
        return None
    text = session_metadata.get("visitor_instructions")
    if not isinstance(text, str) or not text.strip():
        return None
    return text.strip()[:14_000]
