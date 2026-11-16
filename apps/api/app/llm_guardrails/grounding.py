"""Deterministic publish check: a factual block needs source ids.

The LLM fact judge in fact_judge.py stays a second signal. This check does
not call a model.
"""

from __future__ import annotations

from typing import Any, Optional

# Course-engine provenance. Null provenance is pre-engine content and is not gated.
_UNVERIFIED = frozenset({"admin_asserted", "ai_suggested", "external_web"})
_SOURCED = frozenset({"verified"})


def _read(block: Any, name: str) -> Any:
    if isinstance(block, dict):
        return block.get(name)
    return getattr(block, name, None)


def _source_ids(block: Any) -> list:
    raw = _read(block, "source_ids")
    if isinstance(raw, list):
        return [item for item in raw if item]
    return []


def _is_factual(block: Any) -> bool:
    provenance = str(_read(block, "provenance") or "").strip().lower()
    if provenance in _UNVERIFIED or provenance in _SOURCED:
        return True
    if bool(_read(block, "critical")):
        return True
    content = _read(block, "content")
    if isinstance(content, dict) and content.get("factual") is True:
        return True
    return False


def grounding_error(block: Any) -> Optional[str]:
    """None when the block may be published."""
    if not _is_factual(block):
        return None
    provenance = str(_read(block, "provenance") or "").strip().lower()
    title = _read(block, "title") or _read(block, "block_type") or "block"
    if provenance in _UNVERIFIED:
        return f"'{title}' is {provenance} and cannot be published until it is verified."
    if not _source_ids(block):
        return f"'{title}' is factual and has no source_ids."
    return None


def grounding_errors(blocks: Any) -> list[str]:
    errors: list[str] = []
    for block in blocks or []:
        message = grounding_error(block)
        if message:
            errors.append(message)
    return errors
