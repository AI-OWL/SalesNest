"""Normalize stored transcripts for the report card generator."""

from __future__ import annotations

from typing import Any, Dict, List, Optional


def normalize_transcript_for_generator(raw: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Convert TrainingData.get_session_transcript() shape to generator input:
    each item: role, text, timestamp (float seconds).
    """
    if not raw:
        return []
    items = raw.get("transcript") or []
    out: list[dict[str, Any]] = []
    for i, t in enumerate(items):
        role = t.get("role") or "user"
        text = (t.get("content") or t.get("text") or "").strip()
        if not text:
            continue
        out.append({"role": role, "text": text, "timestamp": float(i * 4)})
    return out
