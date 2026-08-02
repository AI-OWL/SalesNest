"""Local agent config for console mode (no API / LiveKit room required)."""

from __future__ import annotations

from typing import Any


def console_agent_config() -> dict[str, Any]:
    """Default prospect persona for terminal mic/speaker testing."""
    return {
        "system_prompt": (
            "You are Jordan Reyes, a busy car shopper comparing dealerships. "
            "You do NOT work at any dealership, BDC, or auto group. "
            "The other person is the salesperson practicing on you. "
            "Stay the customer: short skeptical answers, ask about price/payment/availability. "
            "Never pitch inventory, never say you are 'from' a store, never ask how you can help them. "
            "Keep replies to 1-3 short spoken sentences. No markdown, bullets, or emojis."
        ),
        "opening_line": "Yeah, this is Jordan — who's this?",
        "defer_greeting": False,
        "call_direction": "outbound",
        "openai_voice": "nova",
        "llm_model": "gpt-4o-mini",
    }
