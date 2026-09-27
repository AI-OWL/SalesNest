"""Landing voice-practice personas — visitor is the sales rep; AI is the buyer."""

from __future__ import annotations

from typing import Any, TypedDict


class LandingPersona(TypedDict):
    id: str
    name: str
    gender: str
    opening: str
    fallback: str
    system_prompt: str


async def customer_reply(
    persona: LandingPersona,
    history: list[dict[str, str]],
    user_text: str,
) -> str:
    from app.config import settings

    api_key = (getattr(settings, "OPENAI_API_KEY", None) or "").strip()
    cleaned = (user_text or "").strip()[:600]
    if not cleaned:
        return persona["opening"]
    if not api_key or api_key in ("your_openai_key_here",):
        return persona["fallback"]

    messages: list[dict[str, Any]] = [{"role": "system", "content": persona["system_prompt"]}]
    for turn in history[-10:]:
        role = turn.get("role")
        content = (turn.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content[:800]})
    messages.append({"role": "user", "content": cleaned})

    import httpx

    async with httpx.AsyncClient(timeout=12.0) as client:
        r = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "gpt-4o-mini",
                "temperature": 0.7,
                "max_tokens": 80,
                "messages": messages,
            },
        )
        r.raise_for_status()
        text = (
            (((r.json() or {}).get("choices") or [{}])[0].get("message") or {}).get("content") or ""
        ).strip()
    return text or persona["fallback"]
