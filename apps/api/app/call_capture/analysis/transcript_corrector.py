"""LLM transcript correction layer for live call captures."""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, List, Tuple

from app.config import settings

logger = logging.getLogger(__name__)

_SYSTEM = """You correct sales call transcripts and list changes.
Return ONLY valid JSON:
{
  "corrected_transcript": [{"speaker":"rep|client|unknown","text":"...","start_ms":0,"end_ms":1000}],
  "corrections": [{"original":"...","corrected":"...","start_ms":0,"reason":"filler removal|STT fix|grammar"}]
}
Preserve meaning. Fix STT errors, fillers, and unclear phrases. Keep time blocks when start_ms/end_ms exist."""


async def correct_transcript(raw_chunks: List[Dict[str, Any]]) -> Tuple[List[dict], List[dict]]:
    if not raw_chunks:
        return [], []

    if not settings.OPENAI_API_KEY:
        normalized = [_normalize_chunk(c) for c in raw_chunks]
        return normalized, []

    from app.features.hatch_ai.llm import openai_chat_json

    compact = [
        {
            "speaker": c.get("speaker") or c.get("speaker_label") or "unknown",
            "text": c.get("text") or "",
            "start_ms": c.get("start_ms"),
            "end_ms": c.get("end_ms"),
        }
        for c in raw_chunks
        if (c.get("text") or "").strip()
    ]
    if not compact:
        return [], []

    try:
        result = await openai_chat_json(
            system_prompt=_SYSTEM,
            user_prompt=json.dumps({"segments": compact[:200]}),
            model=settings.DEFAULT_CHAT_MODEL,
            temperature=0.2,
        )
        corrected = result.get("corrected_transcript") or compact
        corrections = result.get("corrections") or []
        return list(corrected), list(corrections)
    except Exception:
        logger.exception("transcript correction failed — using raw")
        return [_normalize_chunk(c) for c in raw_chunks], []


def _normalize_chunk(c: Dict[str, Any]) -> dict:
    return {
        "speaker": c.get("speaker") or c.get("speaker_label") or "unknown",
        "text": (c.get("text") or "").strip(),
        "start_ms": c.get("start_ms"),
        "end_ms": c.get("end_ms"),
        "confidence": c.get("confidence"),
    }
