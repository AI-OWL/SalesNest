"""Rule-based sales coaching pattern tags (fast path before LLM)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import List, Tuple

from app.workspace.coaching.contracts import AttentionType, CoachingPatternTag


@dataclass(frozen=True)
class PatternRule:
    tag: CoachingPatternTag
    patterns: Tuple[re.Pattern, ...]
    severity: str = "medium"
    attention_type: AttentionType = "needs_training"
    weight: float = 1.0


PATTERN_RULES: List[PatternRule] = [
    PatternRule(
        "deal_loss",
        (
            re.compile(r"\blost (the )?deal\b", re.I),
            re.compile(r"\bdeal (was )?lost\b", re.I),
            re.compile(r"\bclosed.?lost\b", re.I),
            re.compile(r"\bdidn'?t (win|close)\b", re.I),
        ),
        severity="high",
    ),
    PatternRule(
        "objection_failure",
        (
            re.compile(r"\bcouldn'?t handle\b", re.I),
            re.compile(r"\bobjection\b", re.I),
            re.compile(r"\bpushback\b", re.I),
            re.compile(r"\bstalled (on|at)\b", re.I),
        ),
    ),
    PatternRule(
        "pricing_pushback",
        (
            re.compile(r"\btoo expensive\b", re.I),
            re.compile(r"\bpricing\b", re.I),
            re.compile(r"\bdiscount(ed|ing)?\b", re.I),
            re.compile(r"\bdropped (the )?price\b", re.I),
            re.compile(r"\bprice (is )?too high\b", re.I),
        ),
        severity="high",
    ),
    PatternRule(
        "demo_mistake",
        (
            re.compile(r"\bdemo (went|was) (wrong|bad|rough)\b", re.I),
            re.compile(r"\bmessed up (the )?demo\b", re.I),
            re.compile(r"\bdemo mistake\b", re.I),
        ),
        severity="high",
    ),
    PatternRule(
        "client_escalation",
        (
            re.compile(r"\bclient (is )?(upset|angry|frustrated)\b", re.I),
            re.compile(r"\bescalat(e|ed|ion)\b", re.I),
            re.compile(r"\bcomplaint\b", re.I),
        ),
        severity="high",
        attention_type="needs_manager_attention",
    ),
    PatternRule(
        "follow_up_gap",
        (
            re.compile(r"\bno follow.?up\b", re.I),
            re.compile(r"\bghost(ed|ing)\b", re.I),
            re.compile(r"\bwent (cold|silent)\b", re.I),
        ),
    ),
    PatternRule(
        "competitor_loss",
        (
            re.compile(r"\bwent with (a )?competitor\b", re.I),
            re.compile(r"\bchose (another|competitor)\b", re.I),
        ),
    ),
    PatternRule(
        "discovery_gap",
        (
            re.compile(r"\bdidn'?t ask\b", re.I),
            re.compile(r"\bmissed (the )?pain\b", re.I),
            re.compile(r"\bweak discovery\b", re.I),
        ),
    ),
    PatternRule(
        "closing_failure",
        (
            re.compile(r"\bcouldn'?t close\b", re.I),
            re.compile(r"\bneed to think about it\b", re.I),
            re.compile(r"\bnot ready to (buy|sign)\b", re.I),
        ),
    ),
    PatternRule(
        "general_struggle",
        (
            re.compile(r"\bstruggling\b", re.I),
            re.compile(r"\bwhat went wrong\b", re.I),
            re.compile(r"\bmistake\b", re.I),
            re.compile(r"\bneed help\b", re.I),
        ),
        severity="medium",
    ),
]

CHAT_PROVIDERS = frozenset({"slack", "google_chat", "microsoft_teams"})


def match_patterns(text: str) -> List[dict]:
    """Return matched pattern tags with severity and attention type."""
    if not text or len(text.strip()) < 8:
        return []
    hits: List[dict] = []
    seen: set[str] = set()
    for rule in PATTERN_RULES:
        for pat in rule.patterns:
            if pat.search(text):
                if rule.tag not in seen:
                    seen.add(rule.tag)
                    hits.append(
                        {
                            "tag": rule.tag,
                            "severity": rule.severity,
                            "attention_type": rule.attention_type,
                            "weight": rule.weight,
                        }
                    )
                break
    return hits
