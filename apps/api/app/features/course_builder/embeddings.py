"""Embeddings with OpenAI primary path and a deterministic local fallback."""

from __future__ import annotations

import hashlib
import logging
import math
from typing import List, Sequence

import httpx

from app.config import settings
from app.features.onboarding_rag.embeddings import to_pgvector_literal

logger = logging.getLogger(__name__)

OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings"
DIMS = 1536


def hash_embedding(text: str, dims: int = DIMS) -> List[float]:
    """Stable unit vector so retrieval still works without an API key."""
    values = [0.0] * dims
    raw = (text or "").encode("utf-8")
    for i in range(dims):
        digest = hashlib.sha256(raw + i.to_bytes(2, "little")).digest()
        values[i] = (int.from_bytes(digest[:2], "little") / 65535.0) * 2 - 1
    norm = math.sqrt(sum(v * v for v in values)) or 1.0
    return [v / norm for v in values]


def embed_texts_sync(texts: Sequence[str]) -> List[List[float]]:
    cleaned = [(t or "").strip()[:8000] for t in texts]
    if not cleaned:
        return []
    key = (settings.OPENAI_API_KEY or "").strip()
    if not key:
        return [hash_embedding(t) for t in cleaned]
    try:
        with httpx.Client(timeout=httpx.Timeout(60.0)) as client:
            response = client.post(
                OPENAI_EMBEDDINGS_URL,
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                json={"model": settings.EMBEDDING_MODEL, "input": list(cleaned)},
            )
            response.raise_for_status()
            payload = response.json()
            rows = sorted(payload.get("data") or [], key=lambda item: item.get("index", 0))
            vectors = [list(map(float, row.get("embedding") or [])) for row in rows]
            if len(vectors) != len(cleaned):
                raise RuntimeError("embedding count mismatch")
            return vectors
    except Exception as exc:
        logger.warning("course_builder embeddings fallback: %s", exc)
        return [hash_embedding(t) for t in cleaned]


def embed_query_sync(text: str) -> List[float]:
    vectors = embed_texts_sync([text])
    return vectors[0] if vectors else hash_embedding(text)


__all__ = ["embed_query_sync", "embed_texts_sync", "hash_embedding", "to_pgvector_literal"]
