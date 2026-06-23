"""LLM transcript correction layer for live call captures."""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, List, Optional, Tuple

from app.call_capture.analysis.speaker_roles import infer_rep_speaker_labels, is_rep_speaker
from app.config import settings

logger = logging.getLogger(__name__)

_SYSTEM = """You correct sales call transcripts and list changes.
The SALES REP on this call is: {rep_name}. Label their lines speaker="rep".
Label all other human participants speaker="client". Use speaker="unknown" only if unclear.

Return ONLY valid JSON:
{
  "corrected_transcript": [
    {"speaker":"rep|client|unknown","text":"...","start_ms":0,"end_ms":1000}
  ],
  "corrections": [
    {
      "original":"...",
      "corrected":"...",
      "start_ms":0,
      "speaker":"rep|client",
      "reason":"filler removal|STT fix|grammar"
    }
  ]
}
Preserve meaning. Fix STT errors, fillers, and unclear phrases.
Only include corrections for lines spoken by the sales rep (speaker=rep)."""


async def correct_transcript(
    raw_chunks: List[Dict[str, Any]],
    *,
    rep_name: Optional[str] = None,
) -> Tuple[List[dict], List[dict]]:
    if not raw_chunks:
        return [], []

    rep_display = (rep_name or "the sales rep").strip() or "the sales rep"

    if not settings.OPENAI_API_KEY:
        normalized = [_normalize_chunk(c, rep_name=rep_display) for c in raw_chunks]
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
            _SYSTEM.format(rep_name=rep_display),
            json.dumps({"segments": compact[:200]}),
            model=settings.DEFAULT_CHAT_MODEL,
            temperature=0.2,
        )
        corrected = result.get("corrected_transcript") or compact
        corrections = _filter_rep_corrections(
            list(result.get("corrections") or []),
            corrected,
            rep_name=rep_display,
        )
        return [_normalize_chunk(c, rep_name=rep_display) for c in corrected], corrections
    except Exception:
        logger.exception("transcript correction failed — using raw")
        return [_normalize_chunk(c, rep_name=rep_display) for c in raw_chunks], []


def _filter_rep_corrections(
    corrections: List[dict],
    transcript: List[dict],
    *,
    rep_name: str,
) -> List[dict]:
    labels = infer_rep_speaker_labels(transcript, rep_name=rep_name)
    rep_ms: set[int] = set()
    for chunk in transcript:
        if is_rep_speaker(
            str(chunk.get("speaker") or ""), rep_name=rep_name, rep_speaker_labels=labels
        ):
            start = chunk.get("start_ms")
            if isinstance(start, int):
                rep_ms.add(start)

    filtered: List[dict] = []
    for item in corrections:
        if not isinstance(item, dict):
            continue
        speaker = str(item.get("speaker") or "").lower()
        start = item.get("start_ms")
        if speaker == "rep":
            filtered.append(item)
            continue
        if isinstance(start, int) and start in rep_ms:
            row = dict(item)
            row["speaker"] = "rep"
            filtered.append(row)
    return filtered


def _normalize_chunk(c: Dict[str, Any], *, rep_name: str) -> dict:
    speaker = c.get("speaker") or c.get("speaker_label") or "unknown"
    labels = infer_rep_speaker_labels([], rep_name=rep_name)
    if is_rep_speaker(str(speaker), rep_name=rep_name, rep_speaker_labels=labels):
        speaker = "rep"
    elif str(speaker).lower() not in ("rep", "client", "unknown"):
        speaker = "client"
    return {
        "speaker": speaker,
        "text": (c.get("text") or "").strip(),
        "start_ms": c.get("start_ms"),
        "end_ms": c.get("end_ms"),
        "confidence": c.get("confidence"),
    }
