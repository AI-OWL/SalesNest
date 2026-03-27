"""Gemini JSON VAD extraction with retries (matches orchestrator backoff style)."""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Tuple

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

GEMINI_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
)


async def extract_vad_via_gemini(
    combined_text: str,
    *,
    max_chars: int = 12000,
    max_retries: int = 2,
) -> Tuple[float, float, float, str]:
    text = combined_text[:max_chars]
    api_key = settings.GEMINI_API_KEY
    if not api_key:
        logger.warning("gemini_vad.no_api_key")
        return 0.5, 0.5, 0.5, "GEMINI_API_KEY not configured"

    system = (
        "You are an expert psycholinguist. Given social media content written by a person, "
        "estimate their emotional baseline on three axes, each scored 0.0–1.0:\n"
        "- Valence: 0 = very negative, 1 = very positive\n"
        "- Arousal: 0 = calm/passive, 1 = excited/energetic\n"
        "- Dominance: 0 = submissive/uncertain, 1 = dominant/confident\n"
        "Return ONLY valid JSON: "
        '{"valence": float, "arousal": float, "dominance": float, "reasoning": string}'
    )
    user = f"Content:\n{text}"

    url = f"{GEMINI_URL}?key={api_key}"
    payload = {
        "contents": [{"role": "user", "parts": [{"text": f"{system}\n\n{user}"}]}],
        "generationConfig": {
            "temperature": 0.0,
            "maxOutputTokens": 512,
            "responseMimeType": "application/json",
        },
    }

    last_err: str = ""
    for attempt in range(max_retries + 1):
        try:
            async with httpx.AsyncClient(timeout=90.0) as client:
                response = await client.post(url, json=payload)
                if response.status_code == 429:
                    wait_time = (2**attempt) * 5
                    logger.warning("gemini_vad.rate_limited", extra={"wait": wait_time})
                    await asyncio.sleep(wait_time)
                    continue
                response.raise_for_status()
                data = response.json()
            raw = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(raw)
            v = float(parsed.get("valence", 0.5))
            a = float(parsed.get("arousal", 0.5))
            d = float(parsed.get("dominance", 0.5))
            reasoning = str(parsed.get("reasoning", ""))
            v = max(0.0, min(1.0, v))
            a = max(0.0, min(1.0, a))
            d = max(0.0, min(1.0, d))
            return v, a, d, reasoning
        except Exception as e:
            last_err = str(e)
            logger.warning(
                "gemini_vad.attempt_failed", extra={"attempt": attempt, "error": last_err}
            )
            if attempt < max_retries:
                await asyncio.sleep((2**attempt) * 2)

    return 0.5, 0.5, 0.5, last_err or "parse failure"
