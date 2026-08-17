"""Helpers for LiveKit hang-up transcripts."""

from __future__ import annotations

_USER_ROLES = {"user", "human", "rep", "learner"}


def transcript_has_speech(entries: object) -> bool:
    """True when the learner spoke at least one turn (not just the AI greeting)."""
    if not isinstance(entries, list):
        return False
    for item in entries:
        if not isinstance(item, dict):
            continue
        role = str(item.get("role") or item.get("speaker") or "").strip().lower()
        if role not in _USER_ROLES:
            continue
        text = item.get("text") or item.get("content") or item.get("message") or ""
        if str(text).strip():
            return True
    return False
