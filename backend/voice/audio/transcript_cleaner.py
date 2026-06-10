"""Normalize STT output before validation / LLM."""

from __future__ import annotations

import re

_LEADING_FILLERS = re.compile(
    r"^(?:um|uh|hmm|ah|er|mm|mhm|uhh|umm|hm|like|you know|so|well)[\s,.\-–—:;']+",
    re.I,
)
_TRAILING_FILLERS = re.compile(
    r"[\s,.\-–—:;']+(?:um|uh|hmm|ah|er|mm|mhm|uhh|umm|hm|like|you know|so|well)$",
    re.I,
)
_MULTI_PUNCT = re.compile(r"([!?])\1{2,}")
_STUTTER = re.compile(r"\b(\w+)(\s+\1\b)+", re.I)


def clean_transcript(text: str) -> str:
    t = (text or "").strip()
    t = _MULTI_PUNCT.sub(r"\1", t)
    t = _STUTTER.sub(r"\1", t)
    prev = None
    while prev != t:
        prev = t
        t = _LEADING_FILLERS.sub("", t).strip()
        t = _TRAILING_FILLERS.sub("", t).strip()
    t = re.sub(r"\s+", " ", t)
    return t.strip()
