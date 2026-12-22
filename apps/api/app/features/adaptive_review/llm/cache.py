"""Hash-keyed LLM response cache backed by ar_llm_cache."""

from __future__ import annotations

import hashlib
import json
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.adaptive_review import ArLlmCache


def cache_key(*, purpose: str, inputs: dict[str, Any], prompt_version: str, model: str) -> str:
    blob = json.dumps(
        {"purpose": purpose, "inputs": inputs, "prompt_version": prompt_version, "model": model},
        sort_keys=True,
        default=str,
    )
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def get_cached(db: Session, key: str) -> Optional[dict[str, Any]]:
    row = db.get(ArLlmCache, key)
    if not row:
        return None
    data = row.response
    return data if isinstance(data, dict) else None


def put_cached(db: Session, key: str, response: dict[str, Any]) -> None:
    row = db.get(ArLlmCache, key)
    if row:
        row.response = response
    else:
        db.add(ArLlmCache(key=key, response=response))
