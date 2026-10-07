"""Market news rules. Pure: which searches a company gets, how a card reads, how lenses page together.

Lenses:
- industry   the whole market (automotive for a Kia store; AI/SaaS/LMS for a software company)
- brand      the maker or the company itself (Kia the carmaker, not Kia of Austin)
- competitor names from Company Information
- local      the store itself, by name and city
- store      internal store updates (objections, what's working, floor activity)
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable, Optional
from uuid import UUID

from .algorithms import clip, strip_html

COMPANY_LENSES = ("brand", "competitor", "local")
PAGE_LENSES = ("all", "industry", "company", "store")
ITEM_KINDS = ("market", "company", "store")
MAX_COMPETITORS = 3
MAX_COMPANY_ORGS = 3
ARTICLES_PER_QUERY = 5
STORE_HISTORY_DAYS = 30
NEWS_PAGE_DEFAULT = 10
NEWS_PAGE_MAX = 30
SUMMARY_CHARS = 320
HEADLINE_CHARS = 220

LENS_LABELS = {
    "industry": "Industry",
    "brand": "Brand",
    "competitor": "Competitor",
    "local": "Your store",
    "store": "Store update",
}


@dataclass(frozen=True)
class NewsQuery:
    lens: str
    subject: str
    query: str


@dataclass(frozen=True)
class NewsRow:
    """One item from any source, normalized so lenses can page together."""

    kind: str
    id: UUID
    lens: str
    subject: str
    headline: str
    summary: str
    category_label: Optional[str]
    source_name: Optional[str]
    source_url: Optional[str]
    at: datetime


def clean_subject(raw: Optional[str]) -> str:
    text = " ".join((raw or "").replace('"', " ").split())
    return text[:80]


_LIST_MARK = re.compile(r"^\s*(?:[-*\u2022]+|\d+[.)])\s*")
MAX_NAME_WORDS = 4
MAX_NAME_CHARS = 40


def competitor_name(raw: Optional[str]) -> str:
    """A name, or "". Company Information sometimes holds research prose instead of names:
    "Hyperbound: A very strong mid-market competitor..." gives "Hyperbound"; a sentence or a
    heading ("The Pure-Play AI Roleplay Platforms (Direct Competitors)") gives nothing."""
    text = _LIST_MARK.sub("", (raw or "").replace("*", "")).strip()
    if ":" in text:
        text = text.split(":", 1)[0].strip()
    name = clean_subject(text)
    if not name or len(name) < 2 or len(name) > MAX_NAME_CHARS:
        return ""
    if len(name.split()) > MAX_NAME_WORDS or "competitor" in name.lower():
        return ""
    if name.endswith((".", ",", "!", "?")):
        return ""
    return name


def competitor_names(raw) -> list[str]:
    """Company Information stores competitors as dicts with a name, or as plain strings."""
    names: list[str] = []
    seen: set[str] = set()
    for entry in raw if isinstance(raw, list) else []:
        value = (
            entry.get("name")
            if isinstance(entry, dict)
            else entry if isinstance(entry, str) else None
        )
        name = competitor_name(value)
        key = name.lower()
        if not name or key in seen:
            continue
        seen.add(key)
        names.append(name)
    return names


def company_news_queries(
    *,
    org_name: Optional[str],
    brand: Optional[str],
    city: Optional[str],
    company_name: Optional[str],
    competitors,
) -> list[NewsQuery]:
    """A Kia dealership searches "Kia" (the maker), its rivals, and "Kia of Austin" Austin (the store).
    A company that is its own brand (SalesNest) gets no separate store search."""
    subject = clean_subject(brand) or clean_subject(company_name) or clean_subject(org_name)
    queries: list[NewsQuery] = []
    if subject:
        queries.append(NewsQuery("brand", subject, f'"{subject}"'))
    taken = {subject.lower()} if subject else set()
    for name in competitor_names(competitors):
        if len([q for q in queries if q.lens == "competitor"]) >= MAX_COMPETITORS:
            break
        if name.lower() in taken:
            continue
        taken.add(name.lower())
        queries.append(NewsQuery("competitor", name, f'"{name}"'))
    store = clean_subject(org_name)
    if store and store.lower() not in taken:
        place = clean_subject(city)
        queries.append(NewsQuery("local", store, f'"{store}" {place}'.strip()))
    return queries


def names_subject(subject: str, title: str, excerpt: str) -> bool:
    """Search engines loosen quoted names ("Quantified AI" matches any AI story). Keep an
    article only when it actually names who the lens is about."""
    needle = " ".join(subject.lower().split())
    if not needle:
        return False
    hay = " ".join(strip_html(f"{title} {excerpt}").lower().split())
    return re.search(rf"(?<![a-z0-9]){re.escape(needle)}(?![a-z0-9])", hay) is not None


def clean_headline(title: str, source_name: Optional[str]) -> str:
    """Google News appends " - Source" to every title."""
    text = strip_html(title)
    source = (source_name or "").strip()
    if source and text.endswith(f" - {source}"):
        text = text[: -len(source) - 3].rstrip()
    return clip(text, HEADLINE_CHARS)


def news_summary(excerpt: str, headline: str) -> str:
    """The feed's excerpt is often just the headline again; then there is no summary."""
    text = strip_html(excerpt)
    if not text:
        return ""
    if text.lower().startswith(headline.lower()[:60]):
        return ""
    return clip(text, SUMMARY_CHARS)


def sort_time(
    published: Optional[datetime], retrieved: Optional[datetime], now: datetime
) -> datetime:
    """Publish time when it is believable, else when we saw it. A future date never jumps the queue."""
    stamp = published or retrieved or now
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    return min(stamp, now)


def page_limit(raw: Optional[int]) -> int:
    if raw is None:
        return NEWS_PAGE_DEFAULT
    return max(1, min(NEWS_PAGE_MAX, int(raw)))


def _key(row: NewsRow) -> tuple[datetime, str]:
    at = row.at if row.at.tzinfo else row.at.replace(tzinfo=timezone.utc)
    return at, str(row.id)


def merge_pages(sources: Iterable[list[NewsRow]], limit: int) -> tuple[list[NewsRow], bool]:
    """Each source already returned up to limit + 1 rows after the cursor, newest first.
    The newest limit + 1 across them is then exact, so has_more is exact too."""
    merged = sorted((row for rows in sources for row in rows), key=_key, reverse=True)
    return merged[:limit], len(merged) > limit


def lens_label(lens: str) -> str:
    return LENS_LABELS.get(lens, lens.title())


def news_card(row: NewsRow) -> dict:
    """The snapshot kept on a Drop that shares this item."""
    return {
        "kind": row.kind,
        "id": str(row.id),
        "lens": row.lens,
        "lens_label": lens_label(row.lens),
        "subject": row.subject,
        "headline": row.headline,
        "summary": row.summary,
        "category_label": row.category_label,
        "source_name": row.source_name,
        "source_url": row.source_url,
        "at": row.at.isoformat(),
    }


_URL = re.compile(r"^https?://", re.IGNORECASE)


def safe_source_url(raw: Optional[str]) -> Optional[str]:
    """Only http(s) links reach the browser."""
    value = (raw or "").strip()
    return value if _URL.match(value) else None
