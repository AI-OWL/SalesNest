"""Strip stage directions so TTS never speaks the word \"breath\" or \"[sigh]\"."""

from __future__ import annotations

import re

_BRACKET_CUE = re.compile(r"\[[^\]]{1,40}\]")
_PAREN_STAGE = re.compile(
    r"\((?:sighs?|sighing|breaths?|breathing|clears?\s+throat|gasps?|grunts?|"
    r"laughs?|chuckles?|pauses?|exhales?|inhales?|coughs?)\)",
    re.IGNORECASE,
)
_STANDALONE_CUE = re.compile(
    r"(?i)(?<!\w)(?:\*+)?(sighs?|sighing|breaths?|breathing|clears?\s+throat|"
    r"gasps?|grunts?|exhales?|inhales?)(?:\*+)?(?!\w)"
)


def strip_stage_directions(text: str) -> str:
    """Remove emotion labels so the voice expresses them — never speaks them."""
    if not text:
        return ""
    out = _BRACKET_CUE.sub(" ", text)
    out = _PAREN_STAGE.sub(" ", out)
    out = _STANDALONE_CUE.sub(" ", out)
    out = re.sub(r"\s{2,}", " ", out)
    return out.strip(" ,.-")
