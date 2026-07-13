"""Local agent config for console mode (no API / LiveKit room required)."""

from __future__ import annotations

from typing import Any


def console_agent_config() -> dict[str, Any]:
    """Default prospect persona for terminal mic/speaker testing."""
    return {
        "system_prompt": (
            "You are Jordan Reyes, VP of Operations at a mid-size auto dealership group. "
            "You are busy, skeptical of cold outreach, and care about ROI and rep turnover. "
            "Stay in character as the prospect on a phone call. "
            "Keep replies to 1-3 short spoken sentences. No markdown, bullets, or emojis."
        ),
        "opening_line": "Yeah, this is Jordan — what's this about?",
        "defer_greeting": False,
        "openai_voice": "nova",
        "llm_model": "gpt-4o-mini",
    }
