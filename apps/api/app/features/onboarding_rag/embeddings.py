"""
OpenAI embeddings helper for onboarding RAG.

Batches inputs into one request where possible and reuses the same connection/retry
posture as ``app.features.hatch_ai.llm`` (OpenAI 429 + transient network handling).
"""

from __future__ import annotations

import asyncio
import logging
import random
from typing import List, Sequence

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings"
_MAX_ATTEMPTS = 5
# OpenAI allows large batches; keep request bodies bounded for reliability.
_MAX_BATCH = 96

_RETRYABLE = (
    httpx.ConnectError,
    httpx.ConnectTimeout,
    httpx.ReadTimeout,
    httpx.WriteTimeout,
    httpx.PoolTimeout,
    httpx.RemoteProtocolError,
    httpx.NetworkError,
)


class EmbeddingError(RuntimeError):
    """Embeddings could not be produced (network, auth, or API error)."""


def _headers() -> dict:
    key = settings.OPENAI_API_KEY
    if not key:
        raise EmbeddingError("OPENAI_API_KEY not configured")
    return {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}


async def _embed_one_batch(client: httpx.AsyncClient, batch: Sequence[str]) -> List[List[float]]:
    payload = {
        "model": settings.EMBEDDING_MODEL,
        "input": list(batch),
        "dimensions": settings.EMBEDDING_DIMENSIONS,
    }
    last_exc: BaseException | None = None
    for attempt in range(_MAX_ATTEMPTS):
        try:
            resp = await client.post(OPENAI_EMBEDDINGS_URL, headers=_headers(), json=payload)
        except _RETRYABLE as exc:
            last_exc = exc
            if attempt >= _MAX_ATTEMPTS - 1:
                raise EmbeddingError("Could not reach OpenAI embeddings endpoint") from exc
            await asyncio.sleep(min(30.0, 1.5**attempt + random.uniform(0, 0.75)))
            continue

        if resp.status_code == 429 or resp.status_code >= 500:
            if attempt >= _MAX_ATTEMPTS - 1:
                raise EmbeddingError(
                    f"OpenAI embeddings failed ({resp.status_code}): {resp.text[:300]}"
                )
            await asyncio.sleep(min(60.0, 2.0**attempt + random.uniform(0, 1.5)))
            continue

        try:
            resp.raise_for_status()
        except httpx.HTTPStatusError as exc:
            raise EmbeddingError(f"OpenAI embeddings error: {resp.text[:300]}") from exc

        data = resp.json().get("data", [])
        # API preserves input order, but sort by index defensively.
        ordered = sorted(data, key=lambda d: d.get("index", 0))
        return [d["embedding"] for d in ordered]

    raise EmbeddingError("OpenAI embeddings failed after retries") from last_exc


async def embed_texts(texts: Sequence[str]) -> List[List[float]]:
    """Embed a list of texts, preserving order. Empty strings get zero vectors."""
    if not texts:
        return []

    dims = settings.EMBEDDING_DIMENSIONS
    results: List[List[float]] = [[] for _ in texts]

    # Embed only non-empty inputs; map back to original positions.
    idx_map: List[int] = []
    payload_texts: List[str] = []
    for i, t in enumerate(texts):
        clean = (t or "").strip()
        if clean:
            idx_map.append(i)
            payload_texts.append(clean[:8000])  # safety cap per chunk
        else:
            results[i] = [0.0] * dims

    if not payload_texts:
        return results

    async with httpx.AsyncClient(timeout=httpx.Timeout(90.0)) as client:
        for start in range(0, len(payload_texts), _MAX_BATCH):
            batch = payload_texts[start : start + _MAX_BATCH]
            vectors = await _embed_one_batch(client, batch)
            for offset, vec in enumerate(vectors):
                results[idx_map[start + offset]] = vec

    return results


async def embed_query(text: str) -> List[float]:
    vecs = await embed_texts([text])
    return vecs[0] if vecs else [0.0] * settings.EMBEDDING_DIMENSIONS


def to_pgvector_literal(vec: Sequence[float]) -> str:
    """Format a float sequence as a pgvector text literal: '[v1,v2,...]'."""
    return "[" + ",".join(f"{float(x):.7g}" for x in vec) + "]"
