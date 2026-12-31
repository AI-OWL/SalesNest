"""Header-preserving chunking and checksum helpers for course sources."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import List, Optional, Tuple

_HEADING_RE = re.compile(r"^\s{0,3}(#{1,6})\s+(.{2,160})\s*$")
_WS_RE = re.compile(r"[ \t\u00a0]+")
CHUNK_SIZE = 900
CHUNK_OVERLAP = 120


@dataclass
class TextChunk:
    chunk_index: int
    content: str
    section: Optional[str]
    locator: str


def sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def sha256_bytes(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def _normalize(text: str) -> str:
    text = _WS_RE.sub(" ", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def heading_segments(text: str) -> List[Tuple[str, str]]:
    stack: List[Tuple[int, str]] = []
    segments: List[Tuple[str, List[str]]] = []
    current: List[str] = []
    crumb = ""

    def flush() -> None:
        body = "\n".join(current).strip()
        if body:
            segments.append((crumb, current.copy()))

    for line in text.splitlines():
        match = _HEADING_RE.match(line)
        if match:
            if current:
                flush()
            level = len(match.group(1))
            title = match.group(2).strip()
            stack[:] = [(lv, name) for lv, name in stack if lv < level]
            stack.append((level, title))
            crumb = " > ".join(name for _, name in stack)
            current = [line]
        else:
            current.append(line)
    if current:
        flush()
    out: List[Tuple[str, str]] = []
    for heading, lines in segments:
        body = _normalize("\n".join(lines))
        if body:
            out.append((heading, body))
    return out or [("", _normalize(text))]


def chunk_text(text: str, *, start_index: int = 0, page_label: str = "") -> List[TextChunk]:
    chunks: List[TextChunk] = []
    index = start_index
    step = max(1, CHUNK_SIZE - CHUNK_OVERLAP)
    for section, body in heading_segments(text):
        prefix = f"[Section: {section}]\n" if section else ""
        start = 0
        n = len(body)
        if n == 0:
            continue
        while start < n:
            end = min(start + CHUNK_SIZE, n)
            piece = f"{prefix}{body[start:end]}".strip()
            if piece:
                locator = section or page_label or f"chunk {index + 1}"
                chunks.append(
                    TextChunk(
                        chunk_index=index,
                        content=piece,
                        section=section or None,
                        locator=locator,
                    )
                )
                index += 1
            if end >= n:
                break
            start += step
    return chunks
