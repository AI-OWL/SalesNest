"""Sanitize voice-bot prospect role titles (customer-side only)."""

from __future__ import annotations

import re

DEFAULT_PROSPECT_ROLE = "Prospective buyer"

# Whole-string replacement on match: intentionally drops any org-name suffix
# (e.g. "VP of Sales · Acme" → "Prospective buyer"). Known trade-off for this hotfix.
_SALES_SIDE_ROLE_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(p, re.IGNORECASE)
    for p in (
        r"\bsales\s+managers?\b",
        r"\bmanagers?\s+of\s+sales\b",
        r"\bdirector(?:s)?\s+of\s+sales\b",
        r"\bsales\s+directors?\b",
        r"\bvice\s+presidents?\s+of\s+sales\b",
        r"\bvps?\s+of\s+sales\b",
        r"\bvps?\s+sales\b",
        r"\bhead(?:s)?\s+of\s+sales\b",
        r"\bsales\s+reps?\b",
        r"\bsales\s+representatives?\b",
        r"\baccount\s+executives?\b",
        r"\bae\b",
        r"\bsdr\b",
        r"\bbdr\b",
        r"\bbdc\b",
        r"\baccount\s+managers?\b",
        r"\bsales\s+(engineers?|consultants?|leads?)\b",
        r"\b(chief\s+revenue\s+officer|cro)\b",
        r"\binternet\s+sales\s+managers?\b",
        r"\bf\s*&\s*i\s+managers?\b",
        r"\bservice\s+advisors?\b",
        r"\bdealership\s+(consultant|employee|staff|rep)\b",
        r"\b(product|ev)\s+specialists?\b",
        r"\bsales\s+desk\b",
    )
)


def sanitize_prospect_role(role: str | None, *, fallback: str = DEFAULT_PROSPECT_ROLE) -> str:
    """Return a customer/prospect title; rewrite sales-side titles silently."""
    if not isinstance(role, str):
        return ""
    cleaned = " ".join(role.split()).strip()
    if not cleaned:
        return ""
    if any(p.search(cleaned) for p in _SALES_SIDE_ROLE_PATTERNS):
        return fallback
    return cleaned
