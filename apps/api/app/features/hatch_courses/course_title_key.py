"""Normalize course titles for idempotent draft matching."""

from __future__ import annotations

import re

_COLLAPSE_WS = re.compile(r"\s+")


def course_title_match_key(title: str | None) -> str:
    """Case-insensitive key with collapsed whitespace for duplicate detection."""
    if not title:
        return ""
    return _COLLAPSE_WS.sub(" ", title.strip().casefold())
