"""
Post-process LLM feedback to drop common hallucinations (non-English, STT artifacts).

Used by transcript scoring and report-card generation. No DB migration required.
"""

from __future__ import annotations

import logging
import re
from typing import Iterable, List, Sequence

logger = logging.getLogger(__name__)

DISALLOWED_LANGUAGE_MARKERS: tuple[str, ...] = (
    "German",
    "French",
    "Spanish",
    "Mandarin",
    "Italian",
    "Portuguese",
    "Japanese",
    "Korean",
    "auf Wiedersehen",
    "bonjour",
    "hola",
    "guten",
    "merci",
    "danke",
    "bitte",
    "gracias",
    "ciao",
    "ni hao",
)

# Primary-subject artifact patterns (feedback *about* these, not incidental mentions)
ARTIFACT_PRIMARY_SUBJECT_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"(\bha\b[\s,]*){3,}", re.IGNORECASE),
    re.compile(r"(\blol\b[\s,]*){2,}", re.IGNORECASE),
    re.compile(r"(\bum\b[\s,]*){4,}", re.IGNORECASE),
    re.compile(r"\bhaha\b", re.IGNORECASE),
)


def _item_matches_disallowed_language(text: str) -> bool:
    low = text.lower()
    return any(m.lower() in low for m in DISALLOWED_LANGUAGE_MARKERS)


def _item_is_artifact_primary_subject(text: str) -> bool:
    t = text.strip()
    if not t:
        return False
    for pat in ARTIFACT_PRIMARY_SUBJECT_PATTERNS:
        if pat.search(t):
            # Drop only if the item is mostly the artifact (short coaching bullet)
            if len(t) < 220:
                return True
            # Longer text: require pattern to cover a large share of words
            hit_spans = sum(len(m.group(0)) for m in pat.finditer(t))
            if hit_spans >= len(t) * 0.35:
                return True
    return False


def filter_feedback_string_list(
    items: Sequence[str] | None,
    *,
    session_id: str | None = None,
    context: str = "feedback",
) -> List[str]:
    """Remove list entries that fail language / artifact checks; log removals."""
    if not items:
        return []
    out: List[str] = []
    sid = session_id or "unknown"
    for item in items:
        s = str(item).strip()
        if not s:
            continue
        if _item_matches_disallowed_language(s):
            logger.warning(
                "feedback_text_filters.language_marker_removed item=%r session=%s ctx=%s",
                s[:200],
                sid,
                context,
            )
            continue
        if _item_is_artifact_primary_subject(s):
            logger.warning(
                "feedback_text_filters.artifact_removed item=%r session=%s ctx=%s",
                s[:200],
                sid,
                context,
            )
            continue
        out.append(s)
    return out


def user_snippet_in_transcript(user_said: str, user_corpus: str, *, min_overlap: int = 4) -> bool:
    """True if user_said is plausibly grounded in actual user lines (substring / token overlap)."""
    us = (user_said or "").strip().lower()
    if not us:
        return False
    corpus = (user_corpus or "").lower()
    if len(us) >= min_overlap and us in corpus:
        return True
    # Short STT lines: require 2+ significant tokens in corpus
    tokens = [w for w in re.split(r"\s+", us) if len(w) >= 3]
    if len(tokens) >= 2 and all(t in corpus for t in tokens[:3]):
        return True
    return False


def filter_user_turn_coaching(
    coaching: Iterable[dict] | None,
    user_corpus: str,
    *,
    session_id: str | None = None,
) -> List[dict]:
    """Drop coaching rows whose user_said does not appear in transcript user text."""
    if not coaching:
        return []
    sid = session_id or "unknown"
    cleaned: List[dict] = []
    for item in coaching:
        if not isinstance(item, dict):
            continue
        us = str(item.get("user_said", "")).strip()
        if not user_snippet_in_transcript(us, user_corpus):
            logger.warning(
                "feedback_text_filters.coaching_ungrounded_removed user_said=%r session=%s",
                us[:120],
                sid,
            )
            continue
        cleaned.append(item)
    return cleaned
