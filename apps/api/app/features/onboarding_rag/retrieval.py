"""Hybrid retrieval helpers for onboarding field extraction.

Small corpora are ranked in-process by keyword overlap so each field group sees
the pages that actually mention its facts. Larger corpora merge those keyword
hits with pgvector neighbors. Chunk identity is (filename, chunk_index, page)
because chunk_index restarts when a session is re-ingested.
"""

from __future__ import annotations

import re
from typing import Iterable, List, Sequence

_TOKEN = re.compile(r"[a-z0-9]{3,}")
_STOP = frozenset(
    """
    the and for with from that this your our are was were been have has had not
    but you they their its into about over than then them what who how why when
    where which also any all can may per via
    """.split()
)

GROUP_CONTEXT_LIMIT = 18
CORPUS_SCAN_LIMIT = 2000


def query_tokens(query: str) -> List[str]:
    return [t for t in _TOKEN.findall((query or "").lower()) if t not in _STOP]


def keyword_score(query: str, text: str) -> float:
    tokens = query_tokens(query)
    if not tokens:
        return 0.0
    blob = (text or "").lower()
    unique = list(dict.fromkeys(tokens))
    hits = sum(1 for token in unique if token in blob)
    return hits / len(unique)


def chunk_identity(chunk: object) -> tuple:
    return (
        getattr(chunk, "filename", None),
        getattr(chunk, "chunk_index", None),
        getattr(chunk, "page_no", None),
    )


def _chunk_blob(chunk: object) -> str:
    section = getattr(chunk, "section", None) or ""
    text = getattr(chunk, "content_text", None) or ""
    return f"{section}\n{text}"


def rank_chunks_for_queries(
    chunks: Sequence[object],
    queries: Sequence[str],
    *,
    limit: int,
) -> List[object]:
    """Return the chunks whose text best matches any query in the group."""
    if not chunks or limit <= 0:
        return []
    scored = []
    for chunk in chunks:
        blob = _chunk_blob(chunk)
        score = max((keyword_score(query, blob) for query in queries), default=0.0)
        scored.append((score, chunk))
    scored.sort(key=lambda item: item[0], reverse=True)

    picked: List[object] = []
    seen = set()
    for score, chunk in scored:
        if score <= 0:
            break
        key = chunk_identity(chunk)
        if key in seen:
            continue
        seen.add(key)
        picked.append(chunk)
        if len(picked) >= limit:
            return picked

    # Queries can miss paraphrases. Keep a small prefix of the corpus so a
    # group is never extracted against an empty context when text exists.
    floor = min(8, limit)
    if len(picked) < floor:
        for _, chunk in scored:
            key = chunk_identity(chunk)
            if key in seen:
                continue
            seen.add(key)
            picked.append(chunk)
            if len(picked) >= floor:
                break
    return picked


def merge_retrieved(
    primary: Iterable[object],
    extra: Iterable[object],
    *,
    limit: int,
) -> List[object]:
    """Keep vector hits first, then keyword hits, de-duplicated."""
    out: List[object] = []
    seen = set()
    for hit in list(primary) + list(extra):
        key = chunk_identity(hit)
        if key in seen:
            continue
        seen.add(key)
        out.append(hit)
        if len(out) >= limit:
            break
    return out


def recall_at_k(retrieved_texts: Sequence[str], needle: str) -> float:
    """1.0 when the expected phrase appears in the retrieved window, else 0.0."""
    target = (needle or "").strip().lower()
    if not target:
        return 0.0
    blob = "\n".join(retrieved_texts).lower()
    return 1.0 if target in blob else 0.0
