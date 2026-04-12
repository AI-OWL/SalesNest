"""LLM classification of arbitrary lead-form key/value pairs (TikTok custom fields, Google columns)."""

from __future__ import annotations

import json
import logging
from typing import Any

from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)


async def classify_automotive_field_map(field_map: dict[str, str]) -> dict[str, Any]:
    """
    Map free-form keys (CUSTOM_0001, column labels, etc.) to structured automotive fields.
    Returns dict with keys: vehicle_model, vehicle_make, timeframe, budget (number|null),
    finance_method, has_trade_in, comments.
    """
    if not field_map:
        return {}

    fields_text = "\n".join(f"{k}: {v}" for k, v in field_map.items())
    system = (
        "You extract structured automotive lead data. Return ONLY valid JSON with keys: "
        "vehicle_model (string), vehicle_make (string), timeframe (string), budget (number or null, monthly USD), "
        "finance_method (string: finance|lease|cash or empty), has_trade_in (boolean), comments (string). "
        "Use empty string where unknown."
    )
    user = f"Form answers:\n{fields_text}"
    try:
        data = await openai_chat_json(system, user, temperature=0.1)
        if isinstance(data, dict):
            return data
    except Exception as e:
        logger.warning("classify_automotive_field_map failed: %s", e)
    return {}
