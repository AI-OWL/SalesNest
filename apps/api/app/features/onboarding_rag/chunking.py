"""
Page-aware chunking.

Splits each extracted page into overlapping character windows and carries page +
section metadata so retrieved chunks can cite "filename, p. N". Section is inferred
from the nearest Markdown-style heading inside the page text when present.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import List, Optional

from app.config import settings

from .extraction import ExtractedDocument

_HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.{2,120})$", re.MULTILINE)
_WS_RE = re.compile(r"[ \t\u00a0]+")


@dataclass
class Chunk:
    chunk_index: int
    page_no: Optional[int]
    section: Optional[str]
    source_type: str
    filename: str
    content_text: str
    content_hash: str


def _normalize(text: str) -> str:
    text = _WS_RE.sub(" ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _nearest_heading(text: str) -> Optional[str]:
    m = None
    for m in _HEADING_RE.finditer(text):
        pass
    if m:
        return m.group(1).strip()[:120]
    return None


def chunk_document(doc: ExtractedDocument, *, start_index: int = 0) -> List[Chunk]:
    """Window each page into chunks. Returns chunks with a globally increasing index."""
    chunk_size = max(200, settings.ONBOARDING_RAG_CHUNK_SIZE)
    overlap = max(0, min(settings.ONBOARDING_RAG_CHUNK_OVERLAP, chunk_size // 2))
    step = max(1, chunk_size - overlap)

    chunks: List[Chunk] = []
    index = start_index

    for page in doc.pages:
        normalized = _normalize(page.text)
        if not normalized:
            continue
        section = _nearest_heading(page.text)
        n = len(normalized)
        start = 0
        while start < n:
            end = min(start + chunk_size, n)
            piece = normalized[start:end].strip()
            if piece:
                chunks.append(
                    Chunk(
                        chunk_index=index,
                        page_no=page.page_no,
                        section=section,
                        source_type=doc.source_type,
                        filename=doc.filename,
                        content_text=piece,
                        content_hash=_content_hash(piece),
                    )
                )
                index += 1
            if end >= n:
                break
            start += step

    return chunks
