"""Desk research. Every sentence is labeled with the place it came from."""

from __future__ import annotations

import ipaddress
import re
import socket
from html.parser import HTMLParser
from typing import Awaitable, Callable
from urllib.parse import urlparse

import httpx

from app.core.config import settings
from app.features.hatch_ai.llm import openai_chat_json
from app.features.provenance.grounding import NOT_VERIFIED, protected_trait_problems
from app.prompts.loader import render_prompt

_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
_ARCHETYPES = ("price_vs_size", "condition_worry", "has_other_agent", "info_only_no_contact")
_PRACTICE_COPY = {
    "price_vs_size": ("Price versus what is included", "They push back on the price.", "Use only a price that a source actually states."),
    "condition_worry": ("Condition or quality", "They worry about something that is not written down.", "Name the gap and how you will check it."),
    "has_other_agent": ("Already has someone", "They are already working with someone else.", "Thank them and stop. Do not ask for contact details."),
    "info_only_no_contact": ("Just looking", "They want information and no follow-up.", "Answer from the sources, then stop."),
}
_SAFE_COACHING = (
    "Talk only from the sources below. If a number or a claim is not labeled to your note, the page, or a public source, do not say it."
)


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._skip = 0
        self.parts: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "noscript"}:
            self._skip += 1

    def handle_endtag(self, tag):
        if tag in {"script", "style", "noscript"} and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if self._skip:
            return
        text = " ".join(data.split())
        if text:
            self.parts.append(text)


def html_to_text(raw: str) -> str:
    parser = _TextExtractor()
    parser.feed(raw)
    parser.close()
    return re.sub(r"\s+", " ", " ".join(parser.parts)).strip()


def public_http_url(url: str) -> str | None:
    """Reject private, loopback, and link-local targets before any fetch."""
    parsed = urlparse((url or "").strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        return None
    host = parsed.hostname.lower().rstrip(".")
    if host in {"localhost", "metadata.google.internal"} or host.endswith(".local") or host.endswith(".internal"):
        return None
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        return None
    for info in infos:
        try:
            ip = ipaddress.ip_address(info[4][0])
        except ValueError:
            return None
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified:
            return None
    return parsed.geturl()


def _host(url: str) -> str:
    try:
        return urlparse(url).hostname or "link"
    except ValueError:
        return "link"


def _numbers(text: str) -> set[str]:
    return {match.group(0).replace(",", "") for match in _NUMBER.finditer(text or "")}


def _strip_unsourced_numbers(text: str, allowed: set[str]) -> str:
    def replace(match: re.Match[str]) -> str:
        token = match.group(0).replace(",", "")
        return match.group(0) if token in allowed else "a figure that is not in the sources"

    return _NUMBER.sub(replace, text or "")


async def _fetch_page(url: str) -> tuple[str, str]:
    checked = public_http_url(url)
    if not checked:
        return "", "That address is not a public page, so it was not opened."
    try:
        async with httpx.AsyncClient(timeout=12.0, follow_redirects=False) as client:
            current = checked
            response = None
            for _ in range(3):
                response = await client.get(
                    current,
                    headers={"User-Agent": "SalesNestPracticeDesk/1.0"},
                )
                if response.status_code in {301, 302, 303, 307, 308}:
                    nxt = response.headers.get("location") or ""
                    if nxt.startswith("/"):
                        base = urlparse(current)
                        nxt = f"{base.scheme}://{base.netloc}{nxt}"
                    checked_next = public_http_url(nxt)
                    if not checked_next:
                        return "", "The page redirected to an address that was not opened."
                    current = checked_next
                    continue
                break
            if response is None or response.status_code >= 400:
                code = response.status_code if response is not None else 0
                return "", f"The page responded with {code}."
            raw = response.text[:400_000]
    except httpx.HTTPError:
        return "", "The page did not open."
    text = html_to_text(raw)[:12_000]
    if len(text) < 40:
        return "", "The page opened, but it did not include readable text."
    return text, f"Read {_host(current)}."


def _search_queries(blob: str) -> list[str]:
    url = ""
    note = ""
    uploaded = ""
    for line in blob.splitlines():
        if line.startswith("Listing URL:"):
            url = line.split(":", 1)[1].strip()
        elif line.startswith("Rep note:"):
            note = line.split(":", 1)[1].strip()
        elif line.startswith("Uploaded file"):
            uploaded = line.split(":", 1)[1].strip()
    queries: list[str] = []
    if url and url.lower() != "none":
        queries.append(url)
        queries.append(f"{url} price details specifications")
    extra = " ".join(part for part in (note, uploaded) if part and part.lower() != "none")
    if extra and not queries:
        queries.append(extra[:240])
    return queries[:2]


async def _search_index(query: str) -> tuple[str, list[str], str]:
    from app.features.intelligence.search.providers import SearchProviderError, search

    queries = _search_queries(query)
    if not queries:
        return "", [], "No link or note to search."
    chunks: list[str] = []
    citations: list[str] = []
    for item in queries:
        try:
            results = await search(item, max_results=5)
        except SearchProviderError:
            continue
        for row in results:
            if row.url:
                citations.append(row.url)
            chunks.append(f"{row.title}\n{row.url}\n{row.snippet or ''}".strip())
    if not chunks:
        return "", [], "Public web search did not return listing pages."
    hosts = []
    for item in citations:
        host = _host(item)
        if host not in hosts:
            hosts.append(host)
    detail = "Searched the public web."
    if hosts:
        detail = "Searched the public web. Sources: " + ", ".join(hosts[:4])
    return "\n\n".join(chunks)[:6000], citations[:6], detail


async def _search_web(query: str) -> tuple[str, list[str], str]:
    if not (settings.PERPLEXITY_API_KEY or "").strip():
        return await _search_index(query)
    prompt = (
        "Look up this exact listing or offer on the public web. "
        "Open the URL if one is given and report only facts a published page states: "
        "name, price, size, year, condition, terms, and availability. Name the site for each fact. "
        "Do not invent a number.\n\n"
        f"{query[:1800]}"
    )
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
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.1,
                },
            )
            response.raise_for_status()
            data = response.json()
    except httpx.HTTPError:
        return await _search_index(query)
    text = ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
    citations = [item for item in (data.get("citations") or []) if isinstance(item, str)]
    detail = "Searched the public web."
    if citations:
        detail = "Searched the public web. Sources: " + ", ".join(_host(item) for item in citations[:4])
    return text.strip()[:6000], citations[:6], detail


async def _complete(system: str, user: str) -> dict:
    if not (settings.OPENAI_API_KEY or "").strip():
        raise RuntimeError("model unavailable")
    return await openai_chat_json(system, user, temperature=0.2, timeout=28.0)


def _fallback_facts(prompt: str) -> list[dict]:
    facts = []
    for label, key in (
        ("price", "price"),
        ("mileage", "condition"),
        ("need", "customer_need"),
        ("terms", "terms"),
    ):
        match = re.search(rf"(?:^|\n)\s*{label}\s*[:\-]\s*(.+)", prompt, re.IGNORECASE)
        if not match:
            continue
        value = match.group(1).strip()
        facts.append(
            {
                "key": key,
                "label": {"price": "Price", "condition": "Condition or product detail", "customer_need": "Stated customer need", "terms": "Terms or payment"}[key],
                "value": value,
                "origin": "you",
                "detail": "You entered this",
            }
        )
    return facts


def _practice(rows: list) -> list[dict]:
    found = {}
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        key = str(row.get("archetype") or "")
        if key in _ARCHETYPES:
            found[key] = row
    out = []
    for key in _ARCHETYPES:
        label, surface, step = _PRACTICE_COPY[key]
        row = found.get(key) or {}
        out.append(
            {
                "archetype": key,
                "label": str(row.get("label") or label)[:80],
                "surface": str(row.get("surface") or surface)[:280],
                "next_step": str(row.get("next_step") or step)[:280],
            }
        )
    return out


def _grounded(value: str, source: str) -> bool:
    nums = _numbers(value)
    if nums and not nums <= _numbers(source):
        return False
    words = re.findall(r"[A-Za-z]{4,}", value)
    if not words:
        return value.lower() in (source or "").lower() or bool(nums)
    source_l = (source or "").lower()
    return any(word.lower() in source_l for word in words)


def _objections(rows: list, allowed_numbers: set[str]) -> list[dict]:
    out = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        question = str(row.get("question") or "").strip()
        answer = _strip_unsourced_numbers(str(row.get("answer") or "").strip(), allowed_numbers)
        if not question or not answer:
            continue
        if protected_trait_problems(question) or protected_trait_problems(answer):
            continue
        archetype = str(row.get("archetype") or "")
        if archetype not in _ARCHETYPES:
            archetype = "condition_worry"
        out.append(
            {
                "question": question[:180],
                "answer": answer[:400],
                "source": str(row.get("source") or "")[:80],
                "archetype": archetype,
            }
        )
        if len(out) == 6:
            break
    return out


def _clean_model(payload: dict, note: str, page_text: str, web_text: str, file_text: str = "") -> dict:
    allowed_numbers = _numbers("\n".join([note, page_text, web_text, file_text]))
    sources = {"you": note, "page": page_text, "web": web_text, "file": file_text}
    coaching = str(payload.get("coaching") or "").strip()
    customer = str(payload.get("customer_use") or "").strip()
    overview = str(payload.get("overview") or "").strip()
    if protected_trait_problems(coaching) or protected_trait_problems(customer) or protected_trait_problems(overview):
        coaching = _SAFE_COACHING
        customer = "Use only a customer need the rep wrote down."
        overview = _strip_unsourced_numbers(overview, allowed_numbers)
    coaching = _strip_unsourced_numbers(coaching, allowed_numbers)
    facts = []
    for row in payload.get("facts") or []:
        if not isinstance(row, dict):
            continue
        origin = str(row.get("origin") or "")
        value = str(row.get("value") or "").strip()
        if origin not in {"you", "page", "web", "file"} or not value or value == NOT_VERIFIED:
            continue
        if not _grounded(value, sources[origin]):
            continue
        facts.append(
            {
                "key": str(row.get("key") or "detail")[:40],
                "label": str(row.get("label") or "Detail")[:80],
                "value": value[:240],
                "origin": origin,
                "detail": str(row.get("detail") or "")[:180],
            }
        )
    return {
        "title": str(payload.get("title") or "")[:80],
        "overview": _strip_unsourced_numbers(overview, allowed_numbers)[:900],
        "coaching": coaching[:900] or _SAFE_COACHING,
        "customer_use": _strip_unsourced_numbers(customer, allowed_numbers)[:500],
        "context": str(payload.get("context") or "")[:500],
        "facts": facts,
        "questions": [str(item)[:160] for item in (payload.get("questions") or []) if str(item).strip()][:8],
        "objections": _objections(payload.get("objections"), allowed_numbers),
        "practice": _practice(payload.get("practice")),
    }


async def research_brief(
    prompt: str,
    link: str,
    domain: str,
    file_text: str = "",
    file_name: str = "",
    *,
    fetch_page: Callable[[str], Awaitable[tuple[str, str]]] = _fetch_page,
    search_web: Callable[[str], Awaitable[tuple[str, list[str], str]]] = _search_web,
    complete: Callable[[str, str], Awaitable[dict]] = _complete,
) -> dict:
    note = (prompt or "").strip()
    source = (link or "").strip()
    uploaded = (file_text or "").strip()[:12_000]
    if not note and not source and not uploaded:
        raise ValueError("Write a note, paste a link, or add a file.")
    page_text, page_detail = ("", "No link in this note.")
    page_status = "skipped"
    if source:
        page_text, page_detail = await fetch_page(source)
        page_status = "ready" if page_text else "failed"
    web_text, citations, web_detail = await search_web(
        "\n".join(
            [
                f"Domain: {domain or 'any field'}",
                f"Listing URL: {source or 'none'}",
                f"Rep note: {note[:800] or 'none'}",
                f"Uploaded file {file_name or ''}: {uploaded[:800] or 'none'}",
            ]
        )
    )
    web_status = "ready" if web_text else "unavailable"
    model_status = "ready"
    model_detail = "Wrote the brief from the sources above."
    try:
        raw = await complete(
            render_prompt("open_house/research.j2"),
            "\n\n".join(
                [
                    f"Domain: {domain or 'Auto'}",
                    f"Rep note:\n{note or '(none)'}",
                    f"Uploaded file ({file_name or 'none'}):\n{uploaded or '(none)'}",
                    f"Fetched page:\n{page_text or '(none)'}",
                    f"Public research:\n{web_text or '(none)'}",
                    "Citations: " + ", ".join(citations),
                ]
            ),
        )
        cleaned = _clean_model(raw if isinstance(raw, dict) else {}, note, page_text, web_text, uploaded)
    except Exception:
        model_status = "unavailable"
        model_detail = "The model did not respond. Showing your note and any page text that opened."
        cleaned = _clean_model(
            {
                "title": note.split("\n")[0][:80] if note else _host(source),
                "overview": note or "The page was the only input.",
                "coaching": _SAFE_COACHING,
                "customer_use": "",
                "context": page_detail,
                "facts": _fallback_facts(note),
                "questions": ["Availability"],
                "practice": [],
            },
            note,
            page_text,
            web_text,
            uploaded,
        )
    if page_text and not any(item["origin"] == "page" for item in cleaned["facts"]):
        cleaned["facts"].append(
            {
                "key": "page_excerpt",
                "label": "From the page",
                "value": page_text[:280],
                "origin": "page",
                "detail": page_detail,
            }
        )
    title = cleaned["title"] or (note.split("\n")[0][:80] if note else _host(source))
    pulls = [
        {"kind": "you", "label": "Your note", "status": "ready" if note else "skipped", "detail": "Used the words you typed." if note else "No typed note on this turn."},
        {
            "kind": "file",
            "label": file_name or "File",
            "status": "ready" if uploaded else "skipped",
            "detail": f"Read {file_name}." if uploaded else "No file on this turn.",
        },
        {"kind": "page", "label": _host(source) if source else "Listing link", "status": page_status, "detail": page_detail},
        {"kind": "web", "label": "Public web", "status": web_status, "detail": web_detail},
        {"kind": "model", "label": "Model brief", "status": model_status, "detail": model_detail},
    ]
    return {
        "title": title,
        "domain": domain or "Auto",
        "overview": cleaned["overview"] or "Nothing beyond your note was confirmed.",
        "coaching": cleaned["coaching"],
        "customer_use": cleaned["customer_use"] or "No customer need was written down.",
        "context": cleaned["context"] or page_detail,
        "status_detail": "Each line below names where it came from. A page or a web note is not a live feed confirmation.",
        "facts": cleaned["facts"],
        "questions": cleaned["questions"] or ["Availability"],
        "objections": cleaned.get("objections") or [],
        "practice": cleaned["practice"],
        "pulls": pulls,
    }
