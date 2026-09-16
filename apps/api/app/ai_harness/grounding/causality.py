"""Correlation vs causation constraints for Weekly Digest narratives (Part 3.3).

Causal language is permitted only when BOTH exist:
  1. a logged trigger event
  2. a measurable before/after change

Otherwise all language must use correlational framing ("coincides with",
"alongside", "while"). Never "because of" without evidence.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Optional

from app.ai_harness.types import CausalityMode

# Phrases that assert causality — blocked unless mode == CAUSAL.
_CAUSAL_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(p, re.IGNORECASE)
    for p in (
        r"\bbecause of\b",
        r"\bcaused by\b",
        r"\bas a result of\b",
        r"\bled to\b",
        r"\bresulting in\b",
        r"\bdue to\b",
        r"\bthanks to\b",
        r"\bwhich (?:then )?improved\b",
        r"\bwhich (?:then )?drove\b",
        r"\bdrove the (?:increase|decrease|improvement|decline)\b",
    )
)

_CORRELATION_FRAMING = (
    "coincides with",
    "alongside",
    "while",
    "in the same period as",
    "correlated with",
)


@dataclass(frozen=True)
class TriggerEvent:
    event_id: str
    kind: str  # e.g. module_published, dna_updated, coaching_started
    occurred_at: datetime
    label: str


@dataclass(frozen=True)
class BeforeAfterChange:
    metric: str
    before: float
    after: float
    measured_at: datetime

    @property
    def delta(self) -> float:
        return self.after - self.before

    @property
    def measurable(self) -> bool:
        return abs(self.delta) > 0


class CausalityViolation(ValueError):
    def __init__(self, message: str, *, matches: list[str] | None = None) -> None:
        super().__init__(message)
        self.matches = list(matches or [])


def resolve_causality_mode(
    *,
    trigger: Optional[TriggerEvent],
    change: Optional[BeforeAfterChange],
    allow_causal: bool = True,
) -> CausalityMode:
    if allow_causal and trigger is not None and change is not None and change.measurable:
        # Trigger must precede (or equal) the after measurement
        if trigger.occurred_at <= change.measured_at:
            return CausalityMode.COINCIDES_WITH  # still prefer soft framing by default
    if trigger is not None and change is not None and change.measurable:
        return CausalityMode.COINCIDES_WITH
    return CausalityMode.CORRELATION


def permit_causal_language(
    *,
    trigger: Optional[TriggerEvent],
    change: Optional[BeforeAfterChange],
    controlled_comparison: bool = False,
) -> CausalityMode:
    """Only return CAUSAL when a controlled comparison genuinely supports it."""
    base = resolve_causality_mode(trigger=trigger, change=change)
    if controlled_comparison and base != CausalityMode.CORRELATION:
        return CausalityMode.CAUSAL
    return base


def find_causal_language(text: str) -> list[str]:
    hits: list[str] = []
    for pat in _CAUSAL_PATTERNS:
        for m in pat.finditer(text or ""):
            hits.append(m.group(0))
    return hits


def enforce_causality_framing(text: str, mode: CausalityMode) -> str:
    """Validate narrative framing; raise if causal language used without permit."""
    hits = find_causal_language(text)
    if hits and mode != CausalityMode.CAUSAL:
        raise CausalityViolation(
            f"causal language not permitted in mode={mode.value}: {hits}",
            matches=hits,
        )
    return text


def suggest_framing(mode: CausalityMode) -> str:
    if mode == CausalityMode.CAUSAL:
        return "Use careful causal language only where the controlled comparison supports it."
    if mode == CausalityMode.COINCIDES_WITH:
        return f"Prefer phrasing like: {_CORRELATION_FRAMING[0]}, {_CORRELATION_FRAMING[1]}."
    return f"State correlations only. Allowed framing: {', '.join(_CORRELATION_FRAMING)}."
