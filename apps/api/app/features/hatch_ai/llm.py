"""OpenAI + Perplexity HTTP helpers for Hatch AI."""

import asyncio
import json
import logging
import random
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Dict, Optional, Type

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions"
OPENAI_CHAT_MAX_ATTEMPTS = 5

_RETRYABLE_HTTP_EXCEPTIONS = (
    httpx.ConnectError,
    httpx.ConnectTimeout,
    httpx.ReadTimeout,
    httpx.WriteTimeout,
    httpx.PoolTimeout,
    httpx.RemoteProtocolError,
    httpx.NetworkError,
)


class OpenAIConnectionError(RuntimeError):
    """OpenAI could not be reached after retries (network / TLS / transient outage)."""


class OpenAIRateLimitError(RuntimeError):
    """OpenAI returned HTTP 429 repeatedly."""


def _retry_after_seconds(response: httpx.Response, attempt: int) -> float:
    raw = response.headers.get("retry-after")
    if raw:
        raw = raw.strip()
        try:
            return float(raw)
        except ValueError:
            try:
                dt = parsedate_to_datetime(raw)
                if dt is not None:
                    now = datetime.now(timezone.utc)
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    return max(1.0, (dt - now).total_seconds())
            except (TypeError, ValueError, OSError):
                pass
    base = 2.0**attempt
    return min(60.0, base + random.uniform(0, 1.5))


def _connection_retry_wait(attempt: int) -> float:
    base = 1.5**attempt
    return min(30.0, base + random.uniform(0, 0.75))


def _httpx_timeout(seconds: float) -> httpx.Timeout:
    return httpx.Timeout(
        seconds, connect=min(30.0, seconds), read=seconds, write=seconds, pool=seconds
    )


def _openai_headers() -> Dict[str, str]:
    key = settings.OPENAI_API_KEY
    if not key:
        raise ValueError("OPENAI_API_KEY not configured")
    return {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }


async def _post_openai_chat(
    payload: Dict[str, Any],
    *,
    timeout: float,
) -> httpx.Response:
    last_network_exc: Optional[BaseException] = None

    for attempt in range(OPENAI_CHAT_MAX_ATTEMPTS):
        try:
            async with httpx.AsyncClient(timeout=_httpx_timeout(timeout)) as client:
                response = await client.post(
                    OPENAI_CHAT_URL,
                    headers=_openai_headers(),
                    json=payload,
                )
        except _RETRYABLE_HTTP_EXCEPTIONS as exc:
            last_network_exc = exc
            if attempt >= OPENAI_CHAT_MAX_ATTEMPTS - 1:
                raise OpenAIConnectionError(
                    "Could not reach OpenAI (network or TLS error). Check your internet connection, "
                    "VPN/firewall rules for api.openai.com, and that OPENAI_API_KEY is valid, then retry."
                ) from exc
            wait = _connection_retry_wait(attempt)
            logger.warning(
                "OpenAI connection error (%s); retry in %.1fs (%s/%s)",
                type(exc).__name__,
                wait,
                attempt + 2,
                OPENAI_CHAT_MAX_ATTEMPTS,
            )
            await asyncio.sleep(wait)
            continue

        if response.status_code == 429:
            wait = _retry_after_seconds(response, attempt)
            if attempt >= OPENAI_CHAT_MAX_ATTEMPTS - 1:
                snippet = (response.text or "")[:400]
                raise OpenAIRateLimitError(
                    "OpenAI rate limit (HTTP 429). Wait a few minutes or reduce parallel AI requests. "
                    f"Last response: {snippet}"
                )
            logger.warning(
                "OpenAI rate limited (429); sleeping %.1fs then retry %s/%s",
                wait,
                attempt + 2,
                OPENAI_CHAT_MAX_ATTEMPTS,
            )
            await asyncio.sleep(wait)
            continue

        try:
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            if (
                exc.response is not None
                and exc.response.status_code >= 500
                and attempt < OPENAI_CHAT_MAX_ATTEMPTS - 1
            ):
                wait = _retry_after_seconds(exc.response, attempt)
                logger.warning(
                    "OpenAI server error %s; retry in %.1fs (%s/%s)",
                    exc.response.status_code,
                    wait,
                    attempt + 2,
                    OPENAI_CHAT_MAX_ATTEMPTS,
                )
                await asyncio.sleep(wait)
                continue
            raise

        return response

    if last_network_exc is not None:
        raise OpenAIConnectionError(
            "Could not reach OpenAI after multiple attempts."
        ) from last_network_exc
    raise OpenAIConnectionError("OpenAI request failed with no response.")


def _post_openai_chat_sync(
    payload: Dict[str, Any],
    *,
    timeout: float,
) -> httpx.Response:
    last_network_exc: Optional[BaseException] = None

    for attempt in range(OPENAI_CHAT_MAX_ATTEMPTS):
        try:
            with httpx.Client(timeout=_httpx_timeout(timeout)) as client:
                response = client.post(
                    OPENAI_CHAT_URL,
                    headers=_openai_headers(),
                    json=payload,
                )
        except _RETRYABLE_HTTP_EXCEPTIONS as exc:
            last_network_exc = exc
            if attempt >= OPENAI_CHAT_MAX_ATTEMPTS - 1:
                raise OpenAIConnectionError(
                    "Could not reach OpenAI (network or TLS error). Check connectivity to api.openai.com."
                ) from exc
            wait = _connection_retry_wait(attempt)
            logger.warning(
                "OpenAI connection error (%s); retry in %.1fs (%s/%s)",
                type(exc).__name__,
                wait,
                attempt + 2,
                OPENAI_CHAT_MAX_ATTEMPTS,
            )
            time.sleep(wait)
            continue

        if response.status_code == 429:
            wait = _retry_after_seconds(response, attempt)
            if attempt >= OPENAI_CHAT_MAX_ATTEMPTS - 1:
                raise OpenAIRateLimitError("OpenAI rate limit (HTTP 429).")
            time.sleep(wait)
            continue

        try:
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            if (
                exc.response is not None
                and exc.response.status_code >= 500
                and attempt < OPENAI_CHAT_MAX_ATTEMPTS - 1
            ):
                time.sleep(_retry_after_seconds(exc.response, attempt))
                continue
            raise

        return response

    if last_network_exc is not None:
        raise OpenAIConnectionError(
            "Could not reach OpenAI after multiple attempts."
        ) from last_network_exc
    raise OpenAIConnectionError("OpenAI request failed with no response.")


def _apply_schema_or_object(
    payload: Dict[str, Any],
    schema_model: Optional[Type[Any]],
    schema_name: Optional[str],
) -> bool:
    """Attach response_format. Returns True when strict json_schema is used."""
    if schema_model is None:
        _use_json_object(payload, None)
        return False
    from app.llm_guardrails.openai_strict import openai_response_format

    name = schema_name or getattr(schema_model, "__name__", "payload")
    payload["response_format"] = openai_response_format(schema_model, name=name)
    return True


def _use_json_object(payload: Dict[str, Any], schema_model: Optional[Type[Any]]) -> None:
    """Switch to json_object mode.

    OpenAI 400s json_object unless a message mentions "json", and json_object does not
    enforce shape, so the schema (when known) is spelled out in the system message.
    """
    payload["response_format"] = {"type": "json_object"}
    messages = payload["messages"]
    system = messages[0]
    if schema_model is not None:
        schema = json.dumps(schema_model.model_json_schema(), separators=(",", ":"))
        system["content"] = (
            f"{system['content']}\n\nRespond with a single JSON object matching this "
            f"JSON Schema:\n{schema}"
        )
    elif not any("json" in str(m.get("content") or "").lower() for m in messages):
        system["content"] = f"{system['content']}\n\nRespond with a single JSON object."


def _parse_chat_json(content: str, schema_model: Optional[Type[Any]]) -> Dict[str, Any]:
    parsed = json.loads(content)
    if schema_model is not None:
        return schema_model.model_validate(parsed).model_dump()
    return parsed


async def openai_chat_json(
    system: str,
    user: str,
    model: Optional[str] = None,
    temperature: float = 0.4,
    timeout: float = 90.0,
    schema_model: Optional[Type[Any]] = None,
    schema_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Ask OpenAI for JSON.

    When ``schema_model`` (a Pydantic class) is passed, we use strict
    ``json_schema`` so the model cannot omit fields or return the wrong types.
    Falls back to ``json_object`` if the API rejects the schema.
    """
    from app.enterprise.safety_proxy import screen_model_output, screen_prompt_pair

    resolved_model = model if model is not None else settings.ENRICHMENT_MODEL
    system, user = await screen_prompt_pair(system, user)
    payload: Dict[str, Any] = {
        "model": resolved_model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": temperature,
    }
    used_schema = _apply_schema_or_object(payload, schema_model, schema_name)
    try:
        response = await _post_openai_chat(payload, timeout=timeout)
    except httpx.HTTPStatusError as exc:
        if used_schema and exc.response is not None and exc.response.status_code == 400:
            logger.warning(
                "OpenAI rejected json_schema (%s); retrying with json_object",
                (exc.response.text or "")[:240],
            )
            _use_json_object(payload, schema_model)
            response = await _post_openai_chat(payload, timeout=timeout)
        else:
            raise
    data = response.json()
    content = await screen_model_output(data["choices"][0]["message"]["content"] or "")
    return _parse_chat_json(content, schema_model)


async def openai_vision_json(
    system: str,
    user: str,
    image_data_urls: list[str],
    model: Optional[str] = None,
    temperature: float = 0.2,
    timeout: float = 120.0,
    schema_model: Optional[Type[Any]] = None,
    schema_name: Optional[str] = None,
    detail: str = "low",
) -> Dict[str, Any]:
    """openai_chat_json with images attached to the user turn (``data:`` or https URLs)."""
    from app.enterprise.safety_proxy import screen_model_output, screen_prompt_pair

    resolved_model = model if model is not None else settings.DEFAULT_CHAT_MODEL
    system, user = await screen_prompt_pair(system, user)
    content: list[Dict[str, Any]] = [{"type": "text", "text": user}]
    content += [
        {"type": "image_url", "image_url": {"url": url, "detail": detail}}
        for url in image_data_urls
    ]
    payload: Dict[str, Any] = {
        "model": resolved_model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": content},
        ],
        "temperature": temperature,
    }
    used_schema = _apply_schema_or_object(payload, schema_model, schema_name)
    try:
        response = await _post_openai_chat(payload, timeout=timeout)
    except httpx.HTTPStatusError as exc:
        if used_schema and exc.response is not None and exc.response.status_code == 400:
            logger.warning(
                "OpenAI rejected json_schema for vision (%s); retrying with json_object",
                (exc.response.text or "")[:240],
            )
            _use_json_object(payload, schema_model)
            response = await _post_openai_chat(payload, timeout=timeout)
        else:
            raise
    data = response.json()
    out = await screen_model_output(data["choices"][0]["message"]["content"] or "")
    return _parse_chat_json(out, schema_model)


def openai_chat_json_sync(
    system: str,
    user: str,
    model: Optional[str] = None,
    temperature: float = 0.25,
    timeout: float = 45.0,
    schema_model: Optional[Type[Any]] = None,
    schema_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Same contract as openai_chat_json, for use from threadpool / sync code paths."""
    from app.enterprise.safety_proxy import screen_model_output_sync, screen_prompt_pair_sync

    resolved_model = model if model is not None else settings.ENRICHMENT_MODEL
    system, user = screen_prompt_pair_sync(system, user)
    payload: Dict[str, Any] = {
        "model": resolved_model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": temperature,
    }
    used_schema = _apply_schema_or_object(payload, schema_model, schema_name)
    try:
        response = _post_openai_chat_sync(payload, timeout=timeout)
    except httpx.HTTPStatusError as exc:
        if used_schema and exc.response is not None and exc.response.status_code == 400:
            logger.warning(
                "OpenAI rejected json_schema (%s); retrying with json_object",
                (exc.response.text or "")[:240],
            )
            _use_json_object(payload, schema_model)
            response = _post_openai_chat_sync(payload, timeout=timeout)
        else:
            raise
    data = response.json()
    content = screen_model_output_sync(data["choices"][0]["message"]["content"] or "")
    return _parse_chat_json(content, schema_model)


async def openai_chat_text(
    system: str,
    user: str,
    model: Optional[str] = None,
    temperature: float = 0.5,
) -> str:
    resolved_model = model if model is not None else settings.DEFAULT_CHAT_MODEL
    from app.enterprise.safety_proxy import screen_model_output, screen_prompt_pair

    system, user = await screen_prompt_pair(system, user)
    payload = {
        "model": resolved_model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "temperature": temperature,
    }
    response = await _post_openai_chat(payload, timeout=90.0)
    data = response.json()
    return (await screen_model_output(data["choices"][0]["message"]["content"] or "")).strip()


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
