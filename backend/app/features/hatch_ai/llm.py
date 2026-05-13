"""OpenAI + Perplexity HTTP helpers for Hatch AI."""

import json
import logging
from typing import Any, Dict, Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


async def openai_chat_json(
    system: str,
    user: str,
    model: Optional[str] = None,
    temperature: float = 0.4,
    timeout: float = 90.0,
) -> Dict[str, Any]:
    key = settings.OPENAI_API_KEY
    if not key:
        raise ValueError("OPENAI_API_KEY not configured")

    resolved_model = model if model is not None else settings.ENRICHMENT_MODEL

    async with httpx.AsyncClient(timeout=timeout) as client:
        r = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
            },
            json={
                "model": resolved_model,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "response_format": {"type": "json_object"},
                "temperature": temperature,
            },
        )
        r.raise_for_status()
        data = r.json()
        content = data["choices"][0]["message"]["content"]
        return json.loads(content)


def openai_chat_json_sync(
    system: str,
    user: str,
    model: Optional[str] = None,
    temperature: float = 0.25,
    timeout: float = 45.0,
) -> Dict[str, Any]:
    """Same contract as openai_chat_json, for use from threadpool / sync code paths."""
    key = settings.OPENAI_API_KEY
    if not key:
        raise ValueError("OPENAI_API_KEY not configured")

    resolved_model = model if model is not None else settings.ENRICHMENT_MODEL

    with httpx.Client(timeout=timeout) as client:
        r = client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
            },
            json={
                "model": resolved_model,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "response_format": {"type": "json_object"},
                "temperature": temperature,
            },
        )
        r.raise_for_status()
        data = r.json()
        content = data["choices"][0]["message"]["content"]
        return json.loads(content)


async def openai_chat_text(
    system: str,
    user: str,
    model: Optional[str] = None,
    temperature: float = 0.5,
) -> str:
    key = settings.OPENAI_API_KEY
    if not key:
        raise ValueError("OPENAI_API_KEY not configured")

    resolved_model = model if model is not None else settings.DEFAULT_CHAT_MODEL

    async with httpx.AsyncClient(timeout=90.0) as client:
        r = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
            },
            json={
                "model": resolved_model,
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
                "temperature": temperature,
            },
        )
        r.raise_for_status()
        data = r.json()
        return (data["choices"][0]["message"]["content"] or "").strip()


async def perplexity_company_brief(company_name: str, website: Optional[str]) -> str:
    """Returns plain-text research brief from Perplexity."""
    if not settings.PERPLEXITY_API_KEY:
        raise ValueError("PERPLEXITY_API_KEY not configured")

    w = website or "unknown website"
    prompt = f"""Research the company "{company_name}" (website: {w}).
Summarize in plain text (no JSON):
1) What the company does (2-3 sentences)
2) Core value proposition (1-2 sentences)
3) 3-5 bullet recent news or market headlines with source names
4) 3-5 bullet risk signals or headwinds for their sales teams in 2025-2026
Be factual; cite approximate timeframes when relevant."""

    async with httpx.AsyncClient(timeout=90.0) as client:
        r = await client.post(
            "https://api.perplexity.ai/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.PERPLEXITY_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": "sonar",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.2,
            },
        )
        r.raise_for_status()
        data = r.json()
        return (data.get("choices", [{}])[0].get("message", {}).get("content", "") or "").strip()


async def perplexity_kia_us_market_pulse() -> str:
    """Recent web-grounded pulse on KIA vs major US rivals — optional enrichment for intelligence hub."""
    if not settings.PERPLEXITY_API_KEY:
        return ""

    prompt = """You are researching the U.S. light-vehicle market for Kia America vs Toyota, Hyundai, Honda, Ford.
In plain text (no JSON), write 6-10 tight paragraphs covering:
(1) Latest 12-18 month share/momentum themes for Kia vs those peers (cite approximate timeframes).
(2) Which nameplates and segments are winning or losing for each brand in the U.S.
(3) Incentive / ATP / inventory dynamics briefly.
(4) EV and hybrid narrative comparison.
(5) 4-6 concrete implications for a Kia dealership GM (ethical retail practices only).
Cite that figures are approximate where needed. No markdown headers — use short paragraphs only."""

    async with httpx.AsyncClient(timeout=120.0) as client:
        r = await client.post(
            "https://api.perplexity.ai/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.PERPLEXITY_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": "sonar",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.15,
            },
        )
        r.raise_for_status()
        data = r.json()
        return (data.get("choices", [{}])[0].get("message", {}).get("content", "") or "").strip()
