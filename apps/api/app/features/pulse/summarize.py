"""Grounded market cards. The model may not introduce a figure the article does not contain."""

from __future__ import annotations

import json
import logging

from app.core.config import settings

from .algorithms import accept_model_card, deterministic_card
from .catalog import source_config

logger = logging.getLogger(__name__)


def summarize_article(title: str, excerpt: str, industry: str, topic: str = "") -> dict | None:
    block = source_config(industry) or {}
    keywords = list(block.get("keywords") or [])
    if settings.OPENAI_API_KEY:
        try:
            parsed = _llm_card(title, excerpt, industry, topic)
        except Exception:
            logger.exception("pulse summarizer failed")
            parsed = None
        if parsed is not None:
            accepted = accept_model_card(
                parsed, title, excerpt, minimum=settings.PULSE_MIN_RELEVANCE
            )
            if accepted is not None or (isinstance(parsed, dict) and parsed.get("skip") is True):
                return accepted
    return deterministic_card(title, excerpt, keywords)


def _llm_card(title: str, excerpt: str, industry: str = "", topic: str = "") -> dict | None:
    from openai import OpenAI

    from app.prompts.loader import render_prompt

    prompt = render_prompt(
        "pulse/market_card.j2", {"industry": (industry or "")[:120], "topic": (topic or "")[:120]}
    )
    client = OpenAI(api_key=settings.OPENAI_API_KEY, timeout=12.0)
    response = client.chat.completions.create(
        model=settings.DEFAULT_CHAT_MODEL,
        temperature=0,
        max_tokens=300,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": prompt},
            {
                "role": "user",
                "content": f"Title: {(title or '')[:300]}\nExcerpt: {(excerpt or '')[:1200]}",
            },
        ],
    )
    raw = response.choices[0].message.content or ""
    start = raw.find("{")
    end = raw.rfind("}")
    if start < 0 or end <= start:
        return None
    parsed = json.loads(raw[start : end + 1])
    return parsed if isinstance(parsed, dict) else None
