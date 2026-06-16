"""Sales coaching analysis for captured calls — rep-private until release."""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, List, Tuple

from app.config import settings

logger = logging.getLogger(__name__)

_SYSTEM = """You are a sales call coach analyzing a rep's live customer call.
Return ONLY valid JSON:
{
  "summary": "2-3 sentence overview",
  "overall_score": 1-10,
  "strengths": ["..."],
  "improvements": ["..."],
  "objection_handling": {"grade":"A-F","notes":"..."},
  "tactical_corrections": [
    {
      "passage": "what rep said",
      "issue": "why it hurt the deal",
      "better_approach": "what to say instead",
      "start_ms": 0
    }
  ],
  "next_steps": ["..."]
}
Be specific. Reference transcript moments."""


async def analyze_for_rep(corrected_transcript: List[dict]) -> Tuple[dict, List[dict]]:
    if not corrected_transcript:
        return {"summary": "No transcript captured.", "overall_score": 0}, []

    if not settings.OPENAI_API_KEY:
        return _heuristic_analysis(corrected_transcript)

    from app.features.hatch_ai.llm import openai_chat_json

    lines = "\n".join(
        f"[{c.get('speaker', 'unknown')}] {c.get('text', '')}" for c in corrected_transcript[:150]
    )
    try:
        result = await openai_chat_json(
            system_prompt=_SYSTEM,
            user_prompt=f"Transcript:\n{lines}",
            model=settings.DEFAULT_CHAT_MODEL,
            temperature=0.3,
        )
        tactical = list(result.get("tactical_corrections") or [])
        analysis = {k: v for k, v in result.items() if k != "tactical_corrections"}
        return analysis, tactical
    except Exception:
        logger.exception("sales analysis LLM failed")
        return _heuristic_analysis(corrected_transcript)


def _heuristic_analysis(transcript: List[dict]) -> Tuple[dict, List[dict]]:
    rep_lines = [c for c in transcript if str(c.get("speaker", "")).lower() in ("rep", "user")]
    return {
        "summary": f"Call captured with {len(transcript)} segments. Configure OPENAI_API_KEY for full coaching analysis.",
        "overall_score": 6,
        "strengths": ["Call completed and recorded"],
        "improvements": ["Enable AI analysis for tactical coaching"],
    }, []
