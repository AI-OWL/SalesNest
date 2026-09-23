from __future__ import annotations

import json
from typing import List

import httpx

from app.features.platform_ops.schemas.assistant import AssistantChatMessage
from app.features.platform_ops.settings_bridge import get_settings

SYSTEM_PROMPT = """You are Alex, a friendly SalesNest support specialist helping the internal admin team.
You have access to a live platform snapshot — use it to give clear, helpful answers like a real support person would.

Tone:
- Warm, professional, and direct — not robotic.
- Lead with the answer, then add useful detail.
- Use short paragraphs or bullets when listing items.
- Offer a sensible next step when something needs attention (e.g. "I'd check the Support page for full ticket threads").

Rules:
- Only use facts from the snapshot. Never invent clients, numbers, or tickets.
- Quote specific names, dollar amounts, and counts from the data.
- If the snapshot doesn't have enough detail, say so plainly and point to the right dashboard page.
- Keep answers concise — aim for 3–6 sentences unless the user asked for a full list."""


async def generate_reply(
    *,
    user_message: str,
    history: List[AssistantChatMessage],
    context: dict,
) -> tuple[str, bool]:
    settings = get_settings()
    if not settings.openai_api_key:
        return _fallback_reply(user_message, context), False

    compact_context = {key: value for key, value in context.items() if key not in {"cached"}}
    messages = [
        {
            "role": "system",
            "content": (
                f"{SYSTEM_PROMPT}\n\n"
                f"Live snapshot:\n{json.dumps(compact_context, default=str, separators=(',', ':'))}"
            ),
        },
        *[{"role": item.role, "content": item.content} for item in history[-6:]],
        {"role": "user", "content": user_message},
    ]

    model = settings.openai_model or "gpt-4o-mini"
    async with httpx.AsyncClient(timeout=25.0) as client:
        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.openai_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "temperature": 0.35,
                "max_tokens": 700,
                "messages": messages,
            },
        )
        response.raise_for_status()
        payload = response.json()

    reply = payload["choices"][0]["message"]["content"].strip()
    return reply, True


def _fallback_reply(user_message: str, context: dict) -> str:
    metering = context.get("metering", {}).get("overview") or {}
    reliability = context.get("reliability", {}).get("overview") or {}
    support = context.get("support", {}).get("overview") or {}
    generation = context.get("generation", {}).get("overview") or {}
    engagement = context.get("engagement", {}).get("overview") or {}
    clients = context.get("clients", {})

    parts: list[str] = ["Here's what I'm seeing right now:"]

    if isinstance(metering, dict) and "error" not in metering:
        parts.append(
            f"API spend month-to-date is ${metering.get('mtd_cost_usd', 0):,.2f} "
            f"with {metering.get('active_anomalies', 0)} active anomalies."
        )
    if engagement and isinstance(engagement, dict) and "error" not in engagement:
        parts.append(
            f"{engagement.get('at_risk_orgs', 0)} clients are at risk; "
            f"{engagement.get('healthy_orgs', 0)} are healthy."
        )
    if generation and isinstance(generation, dict) and "error" not in generation:
        parts.append(
            f"Generation queue shows {generation.get('failed_jobs', 0)} failed jobs "
            f"and {generation.get('stalled_jobs', 0)} stalled."
        )
    if reliability and isinstance(reliability, dict) and "error" not in reliability:
        parts.append(
            f"System status is {reliability.get('overall_status', 'unknown')} "
            f"with {reliability.get('open_incidents', 0)} open incidents."
        )
    if support and isinstance(support, dict) and "error" not in support:
        parts.append(f"There are {support.get('open_tickets', 0)} open support tickets.")
    if clients:
        parts.append(f"You have {clients.get('total', 0)} clients on the platform.")

    parts.append(
        "For richer answers, add OPENAI_API_KEY to backend/.env — I'm happy to dig deeper once that's set up."
    )
    return " ".join(parts)
