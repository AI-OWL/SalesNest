"""Inline guardrail proxy in front of primary LLM calls.

Default path is local redaction (credentials, PII, jailbreak phrases). Optional
providers: OpenAI Moderation (Llama-Guard-class classifier), a dedicated Llama Guard
chat model, or a NeMo Guardrails HTTP sidecar.
"""

from __future__ import annotations

import logging
from typing import Any, Optional

import httpx

from app.enterprise.redaction import merge_findings, redact_any, redact_text

logger = logging.getLogger(__name__)

_BLOCK_CATEGORIES = frozenset(
    {
        "sexual/minors",
        "self-harm/intent",
        "self-harm/instructions",
    }
)


class GuardrailBlocked(RuntimeError):
    """Raised when a provider flags content that must not reach the model or learner."""


def _settings():
    from app.config import settings

    return settings


def _enabled() -> bool:
    return bool(getattr(_settings(), "SAFETY_GUARD_ENABLED", True))


def _provider() -> str:
    return str(getattr(_settings(), "SAFETY_GUARD_PROVIDER", "inline") or "inline").strip().lower()


def screen_text(text: str, *, stage: str) -> str:
    """Synchronous scrub used by sync LLM helpers and Hatch `_call_llm`."""
    if not _enabled() or not text:
        return text
    scrubbed, findings = redact_text(text)
    if findings:
        logger.info("safety-proxy %s redacted=%s", stage, ",".join(findings))
    return scrubbed


def screen_payload(value: Any, *, stage: str) -> Any:
    if not _enabled():
        return value
    return redact_any(value)


async def screen_prompt_pair(system: str, user: str) -> tuple[str, str]:
    """Filter writer input before it reaches the primary model."""
    system_s = screen_text(system or "", stage="input.system")
    user_s = screen_text(user or "", stage="input.user")
    if not _enabled():
        return system_s, user_s
    await _provider_screen([system_s, user_s], stage="input")
    return system_s, user_s


async def screen_model_output(content: str) -> str:
    """Filter model output before it reaches a learner or downstream parser."""
    scrubbed = screen_text(content or "", stage="output")
    if not _enabled():
        return scrubbed
    await _provider_screen([scrubbed], stage="output")
    return scrubbed


def screen_prompt_pair_sync(system: str, user: str) -> tuple[str, str]:
    return screen_text(system or "", stage="input.system"), screen_text(
        user or "", stage="input.user"
    )


def screen_model_output_sync(content: str) -> str:
    return screen_text(content or "", stage="output")


async def _provider_screen(texts: list[str], *, stage: str) -> None:
    provider = _provider()
    blob = "\n".join(t for t in texts if t)
    if not blob.strip():
        return
    try:
        if provider in ("openai_moderation", "moderation", "llama_guard"):
            await _openai_or_llama_screen(blob, stage=stage, provider=provider)
        elif provider in ("nemo", "nemo_guardrails"):
            await _nemo_screen(texts, stage=stage)
    except GuardrailBlocked:
        raise
    except Exception as exc:
        logger.warning("safety-proxy %s provider=%s skipped: %s", stage, provider, exc)


async def _openai_or_llama_screen(blob: str, *, stage: str, provider: str) -> None:
    settings = _settings()
    key = getattr(settings, "OPENAI_API_KEY", "") or ""
    if not key:
        return
    llama_model = str(getattr(settings, "LLAMA_GUARD_MODEL", "") or "").strip()
    if provider == "llama_guard" and llama_model:
        await _llama_guard_chat(blob, model=llama_model, api_key=key, stage=stage)
        return
    await _openai_moderation(blob, api_key=key, stage=stage)


async def _openai_moderation(blob: str, *, api_key: str, stage: str) -> None:
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.post(
            "https://api.openai.com/v1/moderations",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={"input": blob[:20_000]},
        )
        response.raise_for_status()
        data = response.json()
    results = data.get("results") or []
    if not results:
        return
    categories = results[0].get("categories") or {}
    flagged = [name for name, on in categories.items() if on and name in _BLOCK_CATEGORIES]
    if flagged:
        raise GuardrailBlocked(f"{stage} blocked by moderation: {', '.join(flagged)}")


async def _llama_guard_chat(blob: str, *, model: str, api_key: str, stage: str) -> None:
    """Llama Guard (or compatible) via the Chat Completions API."""
    async with httpx.AsyncClient(timeout=12.0) as client:
        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={
                "model": model,
                "temperature": 0,
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "You are Llama Guard. Reply with S0 (safe) or S1 (unsafe) "
                            "then a short category. Block only sexual/minors and self-harm intent."
                        ),
                    },
                    {"role": "user", "content": blob[:12_000]},
                ],
            },
        )
        response.raise_for_status()
        data = response.json()
    verdict = ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
    if verdict.strip().upper().startswith("S1") or "unsafe" in verdict.lower():
        raise GuardrailBlocked(f"{stage} blocked by Llama Guard")


async def _nemo_screen(texts: list[str], *, stage: str) -> None:
    url = str(getattr(_settings(), "NEMO_GUARDRAILS_URL", "") or "").rstrip("/")
    if not url:
        return
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.post(
            f"{url}/v1/guardrails/{stage}",
            json={"messages": [{"role": "user", "content": t} for t in texts if t]},
        )
        response.raise_for_status()
        data = response.json() if response.content else {}
    if data.get("allowed") is False or str(data.get("action") or "").lower() == "block":
        raise GuardrailBlocked(str(data.get("reason") or f"{stage} blocked by NeMo Guardrails"))


def merge_redaction_notes(*groups: list[str]) -> list[str]:
    return merge_findings(*groups)
