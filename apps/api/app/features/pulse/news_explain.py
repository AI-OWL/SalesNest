"""A news item explained in place as a long post, so reps learn the story without leaving the floor.

Grounded in the item plus a web search. Every number has to appear in a source, and the
sources used are returned with the post so the reader can see where it came from.
"""

from __future__ import annotations

import re
import threading
import time
from typing import Awaitable, Callable, Optional
from urllib.parse import urlparse

import httpx

from app.core.config import settings
from app.features.provenance.grounding import protected_trait_problems
from app.prompts.loader import render_prompt

from .schemas import NewsExplainOut, NewsItemOut, NewsSourceOut

SourceNote = dict
Searcher = Callable[[NewsItemOut], Awaitable[list[SourceNote]]]
Completer = Callable[[str, str], Awaitable[dict]]

MAX_NOTES = 6
NOTE_CHARS = 900
MAX_PARAGRAPHS = 8
MAX_POINTS = 5
CACHE_SECONDS = 6 * 60 * 60
CACHE_SIZE = 400

_NUMBER = re.compile(r"\d[\d,.]*")
_SENTENCE = re.compile(r"(?<=[.!?])\s+")

_cache: dict[str, tuple[float, NewsExplainOut]] = {}
_cache_lock = threading.Lock()


def host_of(url: Optional[str]) -> str:
    try:
        host = urlparse(url or "").netloc.lower()
    except ValueError:
        return ""
    return host[4:] if host.startswith("www.") else host


def _digits(value: str) -> str:
    return value.replace(",", "").rstrip(".")


def ground_text(text: str, corpus: str) -> str:
    """Drops any sentence that carries a number the sources never state."""
    known = {_digits(match) for match in _NUMBER.findall(corpus)}
    kept = [
        sentence
        for sentence in _SENTENCE.split(text.strip())
        if sentence
        and all(_digits(match) in known for match in _NUMBER.findall(sentence))
        and not protected_trait_problems(sentence)
    ]
    return " ".join(kept).strip()


def _lines(raw, limit: int, corpus: str) -> list[str]:
    if isinstance(raw, str):
        entries = [p.strip() for p in re.split(r"\n\s*\n", raw) if p.strip()] or [raw.strip()]
    elif isinstance(raw, list):
        entries = raw
    else:
        entries = []
    out: list[str] = []
    for entry in entries:
        if not isinstance(entry, str):
            continue
        text = ground_text(entry, corpus)
        if text and text not in out:
            out.append(text[:600])
        if len(out) >= limit:
            break
    return out


def item_note(item: NewsItemOut) -> SourceNote:
    return {
        "name": item.source_name or host_of(item.source_url) or item.lens_label,
        "url": item.source_url,
        "text": f"{item.headline}\n{item.summary}".strip(),
    }


def build_prompt(item: NewsItemOut, notes: list[SourceNote]) -> str:
    blocks = [
        f"[{index}] {note['name']}" + (f" ({note['url']})" if note.get("url") else "") + "\n"
        f"{(note.get('text') or '')[:NOTE_CHARS]}"
        for index, note in enumerate(notes, start=1)
    ]
    return (
        f"Item: {item.headline}\n"
        f"Context: {item.lens_label} · {item.subject}\n"
        f"Published by: {item.source_name or 'unknown'}\n\n"
        "Source notes:\n" + "\n\n".join(blocks)
    )


def fallback_post(item: NewsItemOut, notes: list[SourceNote]) -> NewsExplainOut:
    paragraphs = [item.headline]
    if item.summary:
        paragraphs.append(item.summary)
    for note in notes[1:3]:
        text = (note.get("text") or "").strip()
        if text:
            paragraphs.append(text[:400])
    return NewsExplainOut(
        id=item.id,
        kind=item.kind,
        headline=item.headline,
        post=paragraphs,
        sources=_sources(notes, None),
        generated=False,
    )


def _sources(notes: list[SourceNote], used: Optional[list[int]]) -> list[NewsSourceOut]:
    picked = notes[:1]
    if used:
        picked += [notes[index - 1] for index in used if 1 < index <= len(notes)]
    else:
        picked += notes[1:]
    out: list[NewsSourceOut] = []
    seen: set[str] = set()
    for note in picked:
        key = note.get("url") or note.get("name") or ""
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(
            NewsSourceOut(name=note.get("name") or host_of(note.get("url")), url=note.get("url"))
        )
    return out


def shape_post(item: NewsItemOut, notes: list[SourceNote], raw: dict) -> Optional[NewsExplainOut]:
    corpus = "\n".join(note.get("text") or "" for note in notes) + f"\n{item.headline}"
    post = _lines(raw.get("post"), MAX_PARAGRAPHS, corpus)
    if not post:
        return None
    used = [
        int(value)
        for value in (raw.get("used_sources") or [])
        if isinstance(value, (int, float, str)) and str(value).strip().isdigit()
    ]
    why = _lines([raw.get("why_it_matters")], 1, corpus)
    talk = _lines([raw.get("talking_point")], 1, corpus)
    return NewsExplainOut(
        id=item.id,
        kind=item.kind,
        headline=item.headline,
        post=post,
        key_points=_lines(raw.get("key_points"), MAX_POINTS, corpus),
        why_it_matters=why[0] if why else "",
        talking_point=talk[0] if talk else "",
        sources=_sources(notes, used),
        generated=True,
    )


async def search_notes(item: NewsItemOut) -> list[SourceNote]:
    """Other coverage of the same story. Store updates are internal and never searched."""
    if item.kind == "store":
        return []
    query = item.headline[:240]
    if (settings.PERPLEXITY_API_KEY or "").strip():
        try:
            async with httpx.AsyncClient(timeout=18.0) as client:
                response = await client.post(
                    "https://api.perplexity.ai/chat/completions",
                    headers={
                        "Authorization": f"Bearer {settings.PERPLEXITY_API_KEY}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "sonar",
                        "messages": [
                            {
                                "role": "user",
                                "content": (
                                    "Explain this news story from published coverage: what happened, "
                                    "why, and what it changes. Name the site for each fact. "
                                    f"Do not invent numbers.\n\n{query}"
                                ),
                            }
                        ],
                        "temperature": 0.1,
                    },
                )
                response.raise_for_status()
                data = response.json()
            text = ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
            citations = [c for c in (data.get("citations") or []) if isinstance(c, str)]
            if text.strip():
                notes = [{"name": "Web research", "url": None, "text": text.strip()[:4000]}]
                notes += [{"name": host_of(url), "url": url, "text": ""} for url in citations]
                return notes[:MAX_NOTES]
        except httpx.HTTPError:
            pass
    from app.features.intelligence.search.providers import SearchProviderError, search

    try:
        results = await search(query, max_results=MAX_NOTES)
    except SearchProviderError:
        return []
    return [
        {
            "name": host_of(row.url) or row.title,
            "url": row.url,
            "text": f"{row.title}\n{row.snippet or ''}",
        }
        for row in results
        if row.url
    ][:MAX_NOTES]


async def _complete(system: str, user: str) -> dict:
    from app.features.hatch_ai.llm import openai_chat_json

    if not (settings.OPENAI_API_KEY or "").strip():
        raise RuntimeError("model unavailable")
    return await openai_chat_json(system, user, temperature=0.3, timeout=45.0)


def _cached(key: str) -> Optional[NewsExplainOut]:
    with _cache_lock:
        hit = _cache.get(key)
        if hit and hit[0] > time.monotonic():
            return hit[1]
        _cache.pop(key, None)
    return None


def _remember(key: str, value: NewsExplainOut) -> None:
    with _cache_lock:
        if len(_cache) >= CACHE_SIZE:
            _cache.pop(next(iter(_cache)))
        _cache[key] = (time.monotonic() + CACHE_SECONDS, value)


def clear_cache() -> None:
    with _cache_lock:
        _cache.clear()


async def explain_news(
    item: NewsItemOut,
    *,
    audience: str = "this market",
    search: Searcher = search_notes,
    complete: Completer = _complete,
) -> NewsExplainOut:
    key = f"{item.kind}:{item.id}"
    hit = _cached(key)
    if hit is not None:
        return hit
    try:
        found = await search(item)
    except Exception:
        found = []
    notes = [item_note(item), *found][: MAX_NOTES + 1]
    try:
        raw = await complete(
            render_prompt("pulse/news_explain.j2", {"audience": audience or "this market"}),
            build_prompt(item, notes),
        )
        shaped = shape_post(item, notes, raw if isinstance(raw, dict) else {})
    except Exception:
        shaped = None
    if shaped is None:
        return fallback_post(item, notes)
    _remember(key, shaped)
    return shaped
