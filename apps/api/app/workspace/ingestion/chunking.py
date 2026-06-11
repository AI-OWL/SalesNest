"""
Document chunking for workspace files — fixed-size windows with overlap.
"""

import re
from typing import List

from app.workspace.contracts import DocumentChunkV1
from app.workspace.ingestion.idempotency import content_hash as _hash


def content_hash(text: str) -> str:
    return _hash(text)


def _normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def chunk_text(
    external_file_id: str,
    text: str,
    *,
    chunk_size: int = 1200,
    overlap: int = 150,
) -> List[DocumentChunkV1]:
    normalized = _normalize_whitespace(text)
    if not normalized:
        return []

    chunks: List[DocumentChunkV1] = []
    start = 0
    index = 0
    n = len(normalized)
    step = max(1, chunk_size - overlap)

    while start < n:
        end = min(start + chunk_size, n)
        piece = normalized[start:end]
        chunks.append(
            DocumentChunkV1(
                external_file_id=external_file_id,
                chunk_index=index,
                content_text=piece,
                content_hash=content_hash(piece),
                metadata={"start": start, "end": end},
            )
        )
        index += 1
        if end >= n:
            break
        start += step

    return chunks
