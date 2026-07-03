"""Heuristic: treat STT text as complete thought vs mid-sentence continuation."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Final, List, Tuple

_CONT_WORDS: Final[frozenset[str]] = frozenset(
    {
        "and",
        "but",
        "so",
        "like",
        "because",
        "which",
        "that",
        "who",
        "where",
        "when",
        "if",
        "although",
        "however",
        "therefore",
        "also",
        "plus",
    }
)

_CONT_PHRASES_END: Final[tuple[str, ...]] = (
    "what i mean is",
    "in other words",
    "let me explain",
    "for example",
    "for instance",
    "what happens is",
    "the thing is",
    "here's the thing",
    "the reason is",
    "because if",
    "because when",
    "not only",
    "first of all",
    "number one",
    "to start",
    "um",
    "uh",
    "uhh",
    "umm",
    "you know",
    "i mean",
    "kind of",
    "sort of",
    "so basically",
    "you know what i mean",
)

_COMPLETION_ENDINGS: Final[tuple[str, ...]] = (
    "?",
    ".",
    "right?",
    "okay?",
    "make sense?",
    "does that help",
    "what do you think",
    "thoughts on that",
)


@dataclass
class UtteranceCompletenessChecker:
    """Determines if a transcript is likely complete for response gating."""

    def is_complete(
        self,
        transcript: str,
        *,
        trailing_silence_ms: int,
        utterance_duration_ms: int,
    ) -> Tuple[bool, str]:
        t = transcript.strip()
        if not t:
            return False, "empty"
        transcript_clean = t.lower()
        words: List[str] = re.findall(r"\S+", transcript_clean)
        last_word = re.sub(r"[.,!?;:]+$", "", words[-1]) if words else ""

        if trailing_silence_ms < 500:
            return False, "trailing_silence_too_short"

        for phrase in sorted(_CONT_PHRASES_END, key=len, reverse=True):
            if transcript_clean.endswith(phrase):
                return False, "ends_with_continuation_phrase"

        if last_word in _CONT_WORDS:
            return False, f"ends_with_continuation_word:{last_word}"

        if transcript_clean.endswith("?"):
            return True, "question_asked"

        if utterance_duration_ms > 8000 and trailing_silence_ms > 1200:
            return True, "long_utterance_clear_pause"

        lw = last_word.lower()
        if len(words) < 5 and not transcript_clean.endswith("?"):
            if lw in {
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
                "thanks",
                "please",
            }:
                return True, "short_ack_or_answer"
            return False, "utterance_too_short"

        if trailing_silence_ms > 1500:
            for signal in _COMPLETION_ENDINGS:
                s = signal.lower()
                if transcript_clean.endswith(s):
                    return True, f"completion_signal:{signal}"

        required_silence = 1200 if len(words) < 15 else 800
        if trailing_silence_ms >= required_silence:
            return True, "silence_threshold_met"

        return False, "waiting_for_more"
