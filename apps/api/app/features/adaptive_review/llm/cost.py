"""Rough USD cost estimates for gpt-4o-mini class models."""

from __future__ import annotations

# Approximate list prices (USD / 1M tokens) — override via env later if needed.
_INPUT_PER_M = 0.15
_OUTPUT_PER_M = 0.60


def estimate_cost_usd(*, prompt_tokens: int, completion_tokens: int) -> float:
    return (prompt_tokens / 1_000_000.0) * _INPUT_PER_M + (
        completion_tokens / 1_000_000.0
    ) * _OUTPUT_PER_M
