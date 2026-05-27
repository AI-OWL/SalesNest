"""LLM system prompts for workplace intelligence agents (edit here, not inline in graph nodes)."""

from .system import (
    CURRICULUM_DRAFTER_SYSTEM,
    MISTAKE_EXTRACTOR_SYSTEM,
    PATTERN_MINER_SYSTEM,
    PROBLEM_SPOTTER_SYSTEM,
    TRIAGE_SYSTEM,
)

__all__ = [
    "TRIAGE_SYSTEM",
    "PATTERN_MINER_SYSTEM",
    "MISTAKE_EXTRACTOR_SYSTEM",
    "PROBLEM_SPOTTER_SYSTEM",
    "CURRICULUM_DRAFTER_SYSTEM",
]
