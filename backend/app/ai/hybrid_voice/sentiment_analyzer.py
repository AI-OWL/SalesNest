"""
Sentiment analysis for transcript chunks using OpenAI GPT-4o-mini.

Used to drive real-time emotion updates to PersonaPlex (e.g. user sounds skeptical → bot tone shift).
"""

import json
import logging
from typing import Literal, Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

SENTIMENT_LABELS = Literal[
    "positive", "negative", "neutral", "skeptical", "frustrated", "curious", "enthusiastic"
]

SYSTEM_PROMPT = """You are a sentiment classifier for live voice conversation.
Given a short transcript of what the user just said, output exactly one word: the dominant sentiment.
Allowed labels: positive, negative, neutral, skeptical, frustrated, curious, enthusiastic.
Respond with only that one word, nothing else."""


class SentimentAnalyzer:
    """Lightweight sentiment from transcript via GPT-4o-mini."""

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or settings.OPENAI_API_KEY

    async def analyze(self, transcript: str) -> Optional[str]:
        """
        Return sentiment label for the given transcript, or None if empty/error.
        """
        if not (transcript or "").strip():
            return None
        if not self.api_key:
            return None
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": transcript.strip()[:500]},
                        ],
                        "max_tokens": 10,
                        "temperature": 0,
                    },
                )
                r.raise_for_status()
                data = r.json()
                content = (
                    (data.get("choices") or [{}])[0]
                    .get("message", {})
                    .get("content", "")
                    .strip()
                    .lower()
                )
                if content in (
                    "positive",
                    "negative",
                    "neutral",
                    "skeptical",
                    "frustrated",
                    "curious",
                    "enthusiastic",
                ):
                    return content
                return "neutral"
        except Exception as e:
            logger.warning("Sentiment analysis failed: %s", e)
            return None
