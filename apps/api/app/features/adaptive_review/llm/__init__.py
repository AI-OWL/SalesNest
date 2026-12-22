"""LLM helpers for adaptive review (wraps hatch_ai + feature cache/cost)."""

from .client import (
    extract_items_from_lesson,
    generate_questions_for_item,
    grade_free_text,
    remediate_explanation,
)
from .cost import estimate_cost_usd

__all__ = [
    "estimate_cost_usd",
    "extract_items_from_lesson",
    "generate_questions_for_item",
    "grade_free_text",
    "remediate_explanation",
]
