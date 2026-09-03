"""
Page-aware chunking with heading breadcrumbs.

Splits text into overlapping windows and prefixes each window with the Markdown
heading path (H1 > H2 > …) so nested subsections are retrievable even when they
are not top-level titles.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import List, Optional, Tuple

from app.config import settings

from .extraction import ExtractedDocument

_HEADING_LINE_RE = re.compile(r"^\s{0,3}(#{1,6})\s+(.{2,160})\s*$")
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


def heading_segments(text: str) -> List[Tuple[str, str]]:
    """Split markdown into (breadcrumb, body) using ATX headings of any level."""
    stack: List[Tuple[int, str]] = []
    segments: List[Tuple[str, List[str]]] = []
    current_lines: List[str] = []
    current_crumb = ""

    def flush() -> None:
        body = "\n".join(current_lines).strip()
        if body:
            segments.append((current_crumb, current_lines.copy()))

    for line in text.splitlines():
        match = _HEADING_LINE_RE.match(line)
        if match:
            if current_lines:
                flush()
            level = len(match.group(1))
            title = match.group(2).strip()
            stack = [(lv, name) for lv, name in stack if lv < level]
            stack.append((level, title))
            current_crumb = " > ".join(name for _, name in stack)
            current_lines = [line]
        else:
            current_lines.append(line)
    if current_lines:
        flush()

    out: List[Tuple[str, str]] = []
    for crumb, lines in segments:
        body = _normalize("\n".join(lines))
        if body:
            out.append((crumb, body))
    return out


def _window_text(
    body: str, crumb: str, *, chunk_size: int, step: int
) -> List[Tuple[Optional[str], str]]:
    prefix = f"[Section: {crumb}]\n" if crumb else ""
    n = len(body)
    if n == 0:
        return []
    windows: List[Tuple[Optional[str], str]] = []
    start = 0
    while start < n:
        end = min(start + chunk_size, n)
        piece = body[start:end].strip()
        if piece:
            windows.append((crumb or None, f"{prefix}{piece}".strip()))
        if end >= n:
            break
        start += step
    return windows


def chunk_document(doc: ExtractedDocument, *, start_index: int = 0) -> List[Chunk]:
    """Window each page into chunks. Nested H2/H3 keep their parent heading path."""
    chunk_size = max(200, settings.ONBOARDING_RAG_CHUNK_SIZE)
    overlap = max(0, min(settings.ONBOARDING_RAG_CHUNK_OVERLAP, chunk_size // 2))
    step = max(1, chunk_size - overlap)

    chunks: List[Chunk] = []
    index = start_index

    for page in doc.pages:
        raw = (page.text or "").strip()
        if not raw:
            continue
        segments = heading_segments(raw)
        if not segments:
            normalized = _normalize(raw)
            if not normalized:
                continue
            segments = [("", normalized)]
        for crumb, body in segments:
            for section, piece in _window_text(body, crumb, chunk_size=chunk_size, step=step):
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

    return chunks
