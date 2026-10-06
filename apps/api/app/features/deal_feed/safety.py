"""Stage 2 text classifier. Classification only — this module cannot write Cred, reactions, or Tracks."""

from __future__ import annotations

import logging

from app.core.config import settings

from .algorithms import deterministic_safety, finalize_verdict, parse_classifier_json

logger = logging.getLogger(__name__)


def polish_drop_text(raw: str) -> str:
    """Rewrite a draft into short lines. Classification stays in classify_text."""
    from .algorithms import format_drop_text

    if settings.OPENAI_API_KEY:
        try:
            shaped = _llm_polish(raw)
        except Exception:
            logger.exception("deal feed shape failed")
            shaped = None
        if shaped:
            return shaped[:2000]
    return format_drop_text(raw)


def _llm_polish(raw: str) -> str | None:
    from openai import OpenAI

    from app.prompts.loader import render_prompt

    prompt = render_prompt("deal_feed/shape_drop.j2", {})
    client = OpenAI(api_key=settings.OPENAI_API_KEY, timeout=8.0)
    response = client.chat.completions.create(
        model=settings.DEFAULT_CHAT_MODEL,
        temperature=0.4,
        max_tokens=500,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": prompt},
            {"role": "user", "content": (raw or "")[:4000]},
        ],
    )
    import json

    raw_json = response.choices[0].message.content or ""
    start = raw_json.find("{")
    end = raw_json.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        parsed = json.loads(raw_json[start : end + 1])
    except json.JSONDecodeError:
        return None
    if not isinstance(parsed, dict):
        return None
    text = parsed.get("text")
    if not isinstance(text, str) or not text.strip():
        return None
    return text.strip()


def classify_text(sanitized_text: str, drop_type: str, policy: str) -> dict:
    """Returns a verdict dict. Callers apply it to safety_status. This function does not persist."""
    if settings.OPENAI_API_KEY:
        try:
            parsed = _llm_classify(sanitized_text, drop_type, policy)
        except Exception:
            logger.exception("deal feed classifier failed")
            parsed = None
        if parsed is not None:
            parsed["classifier"] = "llm"
            return parsed
    verdict = deterministic_safety(sanitized_text, drop_type)
    verdict["classifier"] = "deterministic"
    return verdict


def _llm_classify(sanitized_text: str, drop_type: str, policy: str) -> dict | None:
    from openai import OpenAI

    from app.prompts.loader import render_prompt

    prompt = render_prompt(
        "deal_feed/safety_classifier.j2",
        {"drop_type": drop_type, "policy": policy},
    )
    client = OpenAI(api_key=settings.OPENAI_API_KEY, timeout=8.0)
    response = client.chat.completions.create(
        model=settings.DEFAULT_CHAT_MODEL,
        temperature=0,
        max_tokens=200,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": prompt},
            {"role": "user", "content": (sanitized_text or "")[:4000]},
        ],
    )
    raw = response.choices[0].message.content or ""
    parsed = parse_classifier_json(raw)
    if parsed is None:
        return None
    return finalize_verdict(parsed)
