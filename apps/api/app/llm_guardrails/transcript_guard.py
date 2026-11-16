"""Real Call Capture transcripts are not anonymized, so they stay out of learner content."""

from __future__ import annotations

from typing import Any, Optional

_CAPTURE_KEYS = frozenset(
    {
        "captured_call_id",
        "captured_call_transcript_id",
        "unified_session_id",
        "speaker_profile_id",
    }
)
_CAPTURE_SOURCES = frozenset({"call_capture", "captured_call", "unified_session"})


def raw_transcript_error(payload: Any) -> Optional[str]:
    """Return a reason when payload carries a real captured transcript."""
    found = _walk(payload)
    if not found:
        return None
    return "Learner content cannot include a real Call Capture transcript."


def _walk(node: Any) -> bool:
    if isinstance(node, dict):
        source = str(node.get("transcript_source") or node.get("source") or "").strip().lower()
        if source in _CAPTURE_SOURCES and node.get("anonymized") is not True:
            return True
        for key, value in node.items():
            if key in _CAPTURE_KEYS and value not in (None, "", [], {}):
                return True
            if _walk(value):
                return True
        return False
    if isinstance(node, list):
        return any(_walk(item) for item in node)
    return False
