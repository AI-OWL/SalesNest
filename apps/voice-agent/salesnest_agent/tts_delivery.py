"""Apply API-provided LiveKit TTS extras for the active inference model."""

from __future__ import annotations

from typing import Any


def extra_kwargs_for_model(model: str, by_provider: dict[str, Any] | None) -> dict[str, Any]:
    """Return only kwargs supported for this model; omit unknown providers."""
    if not by_provider:
        return {}
    key = (model or "").strip()
    raw = by_provider.get(key)
    if not isinstance(raw, dict):
        return {}
    return {k: v for k, v in raw.items() if v is not None}
