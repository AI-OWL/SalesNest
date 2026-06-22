"""LangGraph node: detect sales coaching signals from chat payloads."""

from __future__ import annotations

from typing import Any

from app.workspace.coaching.detector import detect_signals_from_payloads


async def detect_coaching(state: dict[str, Any]) -> dict[str, Any]:
    payloads = state.get("structured_payloads") or []
    provider = state.get("provider")
    signals = await detect_signals_from_payloads(payloads, provider=provider, use_llm=True)
    return {
        **state,
        "coaching_signals": [s.model_dump(mode="json") for s in signals],
        "coaching_signal_count": len(signals),
    }
