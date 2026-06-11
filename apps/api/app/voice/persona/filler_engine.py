"""
Filler Engine — Natural filler word injection rules.

Fillers are specified in the system prompt, not post-processed.
This module provides the vocabulary and rate-to-prompt conversion.
"""

from typing import Dict, List

HESITATION_FILLERS = ["um", "uh", "let me think", "hmm", "well", "I mean", "you know what"]
SOCIAL_FILLERS = ["you know", "right?", "does that make sense?", "you know what I mean?", "I think"]


def describe_filler_style(
    hesitation_per_min: int,
    social_per_min: int,
) -> str:
    """Return a natural-language description to embed in the system prompt."""
    parts = []
    if hesitation_per_min > 0:
        parts.append(
            f"Use thinking fillers like 'um', 'uh', 'let me see' — about "
            f"{hesitation_per_min} times per minute. Before a difficult question, "
            f"'um' or a brief pause sounds natural."
        )
    if social_per_min > 0:
        parts.append(
            f"Use social connectors like 'you know', 'right?', 'does that make sense?' — "
            f"about {social_per_min} times per minute. When explaining something familiar, "
            f"'you know' signals you expect them to understand."
        )
    if not parts:
        return "Speak without fillers — smooth and deliberate."
    return " ".join(parts)
