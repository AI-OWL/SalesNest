"""
Filters transcribed text before LLM / TTS.

Runs after VAD/STT; rejects non-meaningful or noisy transcripts at DEBUG log level.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from typing import Optional, Set

import structlog

log = structlog.get_logger(__name__)

# Small English helper set — not exhaustive; pairs with script detection.
_ENGLISH_COMMON: Set[str] = {
    "the",
    "a",
    "an",
    "is",
    "are",
    "was",
    "were",
    "be",
    "been",
    "being",
    "have",
    "has",
    "had",
    "do",
    "does",
    "did",
    "will",
    "would",
    "could",
    "should",
    "may",
    "might",
    "must",
    "shall",
    "can",
    "i",
    "you",
    "he",
    "she",
    "it",
    "we",
    "they",
    "what",
    "which",
    "who",
    "this",
    "that",
    "these",
    "those",
    "am",
    "not",
    "no",
    "yes",
    "and",
    "or",
    "but",
    "if",
    "because",
    "as",
    "of",
    "at",
    "by",
    "for",
    "with",
    "about",
    "into",
    "through",
    "during",
    "before",
    "after",
    "above",
    "below",
    "to",
    "from",
    "up",
    "down",
    "in",
    "out",
    "on",
    "off",
    "over",
    "under",
    "again",
    "further",
    "then",
    "once",
    "here",
    "there",
    "when",
    "where",
    "why",
    "how",
    "all",
    "each",
    "every",
    "both",
    "few",
    "more",
    "most",
    "other",
    "some",
    "such",
    "than",
    "too",
    "very",
    "just",
    "own",
    "same",
    "so",
    "call",
    "today",
    "thanks",
    "hello",
    "hi",
    "okay",
    "sure",
}


@dataclass
class ValidationResult:
    is_valid: bool
    rejection_reason: Optional[str]
    cleaned_transcript: str


class InputValidator:
    REJECTION_PATTERNS = [
        re.compile(r"^[hH]{3,}[aA]*$"),
        re.compile(r"^(ha){2,}[ha]*$", re.I),
        re.compile(r"^(he){2,}[he]*$", re.I),
        re.compile(r"^(ho){2,}[ho]*$", re.I),
        re.compile(r"^[lL]{2,}[oO]{2,}[lL]*$"),
        re.compile(r"^\s*$"),
        re.compile(r"^[^a-zA-Z0-9\s]{0,5}$"),
        re.compile(r"^(.)\1{4,}$"),
        re.compile(r"^(?:um|uh|hmm|ah|er|mm|mhm|uhh|umm|hm)[\s,\.]*$", re.I),
    ]
    MIN_WORD_COUNT = 2
    MIN_CHAR_COUNT = 5
    FOREIGN_LANGUAGE_THRESHOLD = 0.7

    def __init__(
        self,
        *,
        min_stt_confidence: Optional[float] = None,
        compat_training: bool = False,
    ) -> None:
        self._min_conf = min_stt_confidence
        self._compat_training = compat_training

    def validate(
        self, transcript: str, *, stt_confidence: Optional[float] = None
    ) -> ValidationResult:
        cleaned = (transcript or "").strip()
        if self._min_conf is not None and stt_confidence is not None:
            if stt_confidence < self._min_conf:
                log.debug(
                    "input_validator.reject",
                    reason="low_stt_confidence",
                    confidence=stt_confidence,
                )
                return ValidationResult(False, "low_stt_confidence", cleaned)

        for pat in self.REJECTION_PATTERNS:
            if pat.match(cleaned):
                log.debug("input_validator.reject", reason="pattern", pattern=pat.pattern)
                return ValidationResult(False, "noise_pattern", cleaned)

        words = [w for w in re.findall(r"[A-Za-z0-9']+", cleaned)]
        if not self._compat_training:
            if len(words) < self.MIN_WORD_COUNT and len(cleaned) < self.MIN_CHAR_COUNT:
                log.debug("input_validator.reject", reason="too_short")
                return ValidationResult(False, "too_short", cleaned)
        elif not words and len(cleaned) < 2:
            log.debug("input_validator.reject", reason="too_short")
            return ValidationResult(False, "too_short", cleaned)

        if self._is_likely_foreign_language(cleaned):
            log.debug("input_validator.reject", reason="likely_non_english")
            return ValidationResult(False, "likely_non_english", cleaned)

        return ValidationResult(True, None, cleaned)

    def _is_likely_foreign_language(self, text: str) -> bool:
        if not text.strip():
            return False
        script_hits = 0
        letters = 0
        for ch in text:
            if ch.isalpha():
                letters += 1
                try:
                    name = unicodedata.name(ch, "")
                except ValueError:
                    continue
                if any(
                    x in name
                    for x in (
                        "CYRILLIC",
                        "ARABIC",
                        "CJK",
                        "HIRAGANA",
                        "KATAKANA",
                        "HANGUL",
                        "DEVANAGARI",
                        "HEBREW",
                        "THAI",
                    )
                ):
                    script_hits += 1
        if letters > 0 and script_hits / letters >= 0.35:
            return True

        # Training compat calls are realtime and noisy; lexical language guessing
        # is too brittle here and can drop valid English turns (e.g. domain terms,
        # short fragments), which makes the bot appear to "restart" mid-call.
        # Keep only the robust non-Latin script gate above for training mode.
        if self._compat_training:
            return False

        tokens = re.findall(r"[A-Za-zÀ-ÿ']+", text.lower())
        if not tokens:
            return False
        en = sum(1 for t in tokens if t in _ENGLISH_COMMON)
        ratio = 1.0 - (en / len(tokens))
        return ratio >= self.FOREIGN_LANGUAGE_THRESHOLD
