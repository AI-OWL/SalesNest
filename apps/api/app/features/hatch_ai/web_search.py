"""OpenAI Responses API web search for course generation.

Uses the built-in ``web_search`` tool. Callers get parsed JSON plus the citation
URLs OpenAI returned, so product facts and images stay tied to a public source.
"""

from __future__ import annotations

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple

import httpx

from app.features.hatch_ai.llm import (
    OPENAI_CHAT_MAX_ATTEMPTS,
    OpenAIConnectionError,
    _httpx_timeout,
    _openai_headers,
)

logger = logging.getLogger(__name__)

OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses"
# web_search is available on these Responses models; try in order.
_SEARCH_MODELS = ("gpt-4.1", "gpt-4o")
_JSON_FENCE = re.compile(r"```(?:json)?\s*([\s\S]*?)```", re.I)


def _output_text(payload: Dict[str, Any]) -> str:
    chunks: List[str] = []
    for item in payload.get("output") or []:
        if not isinstance(item, dict) or item.get("type") != "message":
            continue
        for part in item.get("content") or []:
            if not isinstance(part, dict):
                continue
            if part.get("type") in ("output_text", "text") and part.get("text"):
                chunks.append(str(part["text"]))
    if chunks:
        return "\n".join(chunks).strip()
    return str(payload.get("output_text") or "").strip()


_HTTPS = re.compile(r"https://[^\s\"'<>]+")


def citation_urls(payload: Dict[str, Any]) -> List[str]:
    """Public https URLs cited by the search response, in encounter order."""
    found: List[str] = []
    seen = set()

    def add(url: Any) -> None:
        raw = str(url or "").strip().rstrip(").,]")
        if not raw.startswith("https://") or raw in seen:
            return
        seen.add(raw)
        found.append(raw)

    def walk(value: Any) -> None:
        if isinstance(value, dict):
            for key, child in value.items():
                if key in ("url", "uri", "link") and isinstance(child, str):
                    add(child)
                else:
                    walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)
        elif isinstance(value, str):
            for match in _HTTPS.findall(value):
                add(match)

    walk(payload.get("output") or [])
    return found


def parse_json_object(text: str) -> Dict[str, Any]:
    raw = (text or "").strip()
    if not raw:
        raise ValueError("Web search returned no text")
    fence = _JSON_FENCE.search(raw)
    if fence:
        raw = fence.group(1).strip()
    start, end = raw.find("{"), raw.rfind("}")
    if start < 0 or end <= start:
        raise ValueError("Web search did not return JSON")
    parsed = json.loads(raw[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("Web search JSON was not an object")
    return parsed


async def openai_web_search_json(
    *,
    api_key: str,
    instructions: str,
    query: str,
    timeout: float = 90.0,
) -> Tuple[Dict[str, Any], List[str]]:
    """Run one web-search response and parse a JSON object from the model text."""
    if not (api_key or "").strip():
        raise ValueError("OPENAI_API_KEY not configured")
    last_error: Optional[BaseException] = None
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    # Prefer the shared header helper when settings are loaded; fall back to the passed key.
    try:
        headers = _openai_headers()
    except Exception:
        pass

    async with httpx.AsyncClient(timeout=_httpx_timeout(timeout)) as client:
        for model in _SEARCH_MODELS:
            body = {
                "model": model,
                "tools": [{"type": "web_search"}],
                "include": ["web_search_call.action.sources"],
                "instructions": instructions,
                "input": query,
            }
            for attempt in range(min(3, OPENAI_CHAT_MAX_ATTEMPTS)):
                try:
                    response = await client.post(OPENAI_RESPONSES_URL, headers=headers, json=body)
                except httpx.HTTPError as exc:
                    last_error = exc
                    if attempt >= 2:
                        break
                    continue
                if response.status_code == 400 and "web_search" in (response.text or ""):
                    # Older accounts still expose the preview tool name.
                    body["tools"] = [{"type": "web_search_preview"}]
                    response = await client.post(OPENAI_RESPONSES_URL, headers=headers, json=body)
                if response.status_code in (404, 400) and model != _SEARCH_MODELS[-1]:
                    last_error = RuntimeError(
                        f"web search model {model} rejected ({response.status_code})"
                    )
                    break
                if response.status_code >= 500 and attempt < 2:
                    continue
                if response.status_code >= 400:
                    last_error = RuntimeError(f"OpenAI web search failed ({response.status_code})")
                    logger.warning(
                        "[web-search] %s status=%s body=%s",
                        model,
                        response.status_code,
                        (response.text or "")[:300],
                    )
                    break
                payload = response.json()
                parsed = parse_json_object(_output_text(payload))
                return parsed, citation_urls(payload)
    if isinstance(last_error, httpx.HTTPError):
        raise OpenAIConnectionError("Could not reach OpenAI web search.") from last_error
    raise RuntimeError(str(last_error or "OpenAI web search failed"))
