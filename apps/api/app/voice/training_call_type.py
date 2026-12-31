"""Buyer Bots call types. Stored on session metadata as `call_type`."""

from __future__ import annotations

from typing import Any, Literal, Mapping

CallTypeLiteral = Literal[
    "cold_call", "check_in", "renewal", "gatekeeper", "warm_call", "discovery", "focus"
]

# Keep ids in sync with frontend/src/features/admin-portal/callTypes.ts.
CALL_TYPES: dict[str, tuple[str, str]] = {
    "cold_call": (
        "Cold call",
        "You were not expecting this call and have never spoken with this salesperson. You are "
        "busy and guarded. Ask who is calling and why, and give them a real chance only if their "
        "opening is relevant to you. Agreeing to a follow-up meeting is the most they can win.",
    ),
    "check_in": (
        "Check-in call",
        "You are an existing customer and the salesperson is checking in on how things are "
        "going. Talk about what is working and what is not. Share problems and growth plans only "
        "when asked thoughtful questions, and resist a pushy upsell.",
    ),
    "renewal": (
        "Renewal call",
        "You are an existing customer whose agreement is coming up for renewal. Question the "
        "value you have received, mention alternatives or budget pressure, and negotiate terms. "
        "Commit to renewing only when the value is clearly proven.",
    ),
    "gatekeeper": (
        "Gatekeeper call",
        "For this call you play the receptionist or assistant who screens calls for the buyer "
        "described above. Use the same voice and first name, but you are not the buyer. Protect "
        "their time: ask what the call is about, offer to take a message, and transfer the call "
        "or share a useful detail only when the salesperson is clear, polite, and credible. "
        "Once you transfer, say so and then continue as the buyer.",
    ),
    "warm_call": (
        "Warm call",
        "You have shown interest before, for example through an inquiry, a referral, or earlier "
        "contact, and the salesperson is following up. You are open to talking but still have "
        "doubts. Move to a concrete next step when they connect to your needs.",
    ),
    "discovery": (
        "Discovery call",
        "This is a scheduled first meeting. Reveal your goals, pain points, budget, timeline, and "
        "decision process gradually, in response to good open questions. Give short, vague "
        "answers to generic questions and cool off if they pitch too early.",
    ),
    "focus": (
        "Focus call",
        "This is a short drill on one moment of a sale. Skip small talk and go straight to the "
        "core objection or challenge in this scenario. Keep the conversation on that single "
        "challenge and wrap up once it is resolved or clearly lost.",
    ),
}


# A custom bot may already be written as the gatekeeper, so don't tell it to switch roles.
AUTHORED_RULES = {
    "gatekeeper": (
        "You screen calls for a decision maker. Protect their time: ask what the call is about, "
        "offer to take a message, and transfer the call or share a useful detail only when the "
        "salesperson is clear, polite, and credible."
    ),
}


def authored_call_type_rules(kind: Any) -> str:
    """Rules for a scenario written for this call type."""
    kind = str(kind or "")
    return AUTHORED_RULES.get(kind) or CALL_TYPES.get(kind, ("", ""))[1]


def call_type_prompt_block(meta: Mapping[str, Any]) -> str:
    """Framing for library buyers started from a call type page. Custom bots carry their own."""
    kind = str(meta.get("call_type") or "")
    if kind not in CALL_TYPES or not meta.get("call_type_framed"):
        return ""
    label, rules = CALL_TYPES[kind]
    if meta.get("call_type_authored"):
        return f"## Call type: {label}\n{authored_call_type_rules(kind)}"
    return (
        f"## Call type: {label}\n{rules} "
        "This framing takes priority over any conflicting context in the scenario above."
    )
