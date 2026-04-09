"""Post-STT filters — drop noise-like transcripts before the LLM path."""

from __future__ import annotations

import re
from typing import Final, Tuple

# Strict path: transcripts that should not consume a full LLM turn.
_REJECTION_PATTERNS: Final[tuple[re.Pattern[str], ...]] = (
    re.compile(r"^\s*$"),
    re.compile(r"^[^a-zA-Z0-9]{0,6}$"),
    re.compile(r"^(ha){2,}[ha]*\.?$", re.I),
    re.compile(r"^[hH]{3,}[aA]*\.?$"),
    re.compile(r"^(um+|uh+|hmm+|ah+|er+|mm+)[\s,\.!?]*$", re.I),
    re.compile(r"^(.)\1{5,}$"),
    re.compile(r"^\d{1,3}$"),
)

_LENIENT_MIN_CHARS = 2


def should_reject_transcript_strict(transcript: str) -> Tuple[bool, str]:
    """
    Returns (reject, reason). When reject is True, skip LLM for this turn.
    Keeps short valid answers (yes/no/ok) — those are not matched.
    """
    t = transcript.strip()
    if len(t) < _LENIENT_MIN_CHARS:
        return True, "too_short"
    for i, pat in enumerate(_REJECTION_PATTERNS):
        if pat.match(t):
            return True, f"pattern_{i}"
    word_count = len(t.split())
    if word_count < 2 and not t.endswith("?"):
        # Single-token fillers only — allow "Yes" / "No" / "Sure" as complete turns
        if t.lower().rstrip(".!?") not in {
            "yes",
            "no",
            "ok",
            "okay",
            "sure",
            "yeah",
            "yep",
            "nope",
            "nah",
            "maybe",
        }:
            return True, "insufficient_words"
    return False, "ok"
