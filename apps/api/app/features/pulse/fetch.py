"""Minimal RSS fetch. No card is stored from this module."""

from __future__ import annotations

import logging
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Optional
from urllib.parse import parse_qs, urlparse
from xml.etree import ElementTree

import httpx

from .algorithms import strip_html
from .catalog import NewsSource, channel_url, news_sources

logger = logging.getLogger(__name__)

_UA = "SalesNestPulse/1.0"
MAX_ARTICLE_AGE_DAYS = 7
_FETCH_WORKERS = 6


def parse_rss(xml_text: str, source_name: str) -> list[dict]:
    try:
        root = ElementTree.fromstring(xml_text)
    except ElementTree.ParseError:
        return []
    articles = []
    for node in root.iter("item"):
        title = strip_html(_text(node, "title"))
        link = _article_url(_text(node, "link").strip())
        excerpt = strip_html(_text(node, "description"))
        if not title or not link:
            continue
        articles.append(
            {
                "title": title,
                "excerpt": excerpt,
                "url": link,
                "source_name": _source_name(node) or source_name,
                "published_at": _published(node),
            }
        )
    return articles


def story_key(article: dict) -> str:
    """Same story from two channels: one says "Headline - Reuters", the other just "Headline"."""
    title = (article.get("title") or "").strip()
    source = (article.get("source_name") or "").strip()
    if source and title.endswith(f" - {source}"):
        title = title[: -len(source) - 3]
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()[:90]


def dedupe_articles(articles: list[dict]) -> list[dict]:
    seen_urls: set[str] = set()
    seen_stories: set[str] = set()
    unique = []
    for article in articles:
        url = (article.get("url") or "").strip()
        story = story_key(article)
        if not url or url in seen_urls or (story and story in seen_stories):
            continue
        seen_urls.add(url)
        if story:
            seen_stories.add(story)
        unique.append(article)
    return unique


def is_fresh(article: dict, now: datetime, *, days: int = MAX_ARTICLE_AGE_DAYS) -> bool:
    """Trade feeds and Bing have no date filter of their own. Undated items are kept."""
    published = article.get("published_at")
    return published is None or published >= now - timedelta(days=days)


def interleave(buckets: list[list[dict]], limit: int) -> list[dict]:
    """Round-robin across sources so one busy channel cannot fill the whole feed."""
    picked: list[dict] = []
    depth = 0
    while len(picked) < limit and any(depth < len(bucket) for bucket in buckets):
        for bucket in buckets:
            if depth < len(bucket):
                picked.append(bucket[depth])
        depth += 1
    return dedupe_articles(picked)[:limit]


def fetch_industry_articles(
    industry: str, *, limit: int = 24, per_topic: int = 3, now: Optional[datetime] = None
) -> list[dict]:
    """A few articles from every keyword on every channel, plus the industry's trade outlets."""
    sources = news_sources(industry)
    if not sources:
        return []
    now = now or datetime.now(timezone.utc)
    by_host: dict[str, list[int]] = {}
    for index, source in enumerate(sources):
        by_host.setdefault(urlparse(source.url).hostname or "", []).append(index)
    results: list[list[dict]] = [[] for _ in sources]

    def read_host(indexes: list[int]) -> None:
        for index in indexes:
            results[index] = _read(client, sources[index])

    # One request at a time per site, so a search engine never sees a burst from us.
    with httpx.Client(timeout=8.0, follow_redirects=True, headers={"User-Agent": _UA}) as client:
        with ThreadPoolExecutor(max_workers=_FETCH_WORKERS) as pool:
            list(pool.map(read_host, by_host.values()))
    buckets = []
    for source, articles in zip(sources, results):
        fresh = [item for item in dedupe_articles(articles) if is_fresh(item, now)]
        buckets.append([{**item, "topic": source.topic} for item in fresh[:per_topic]])
    return interleave(buckets, limit)


def fetch_query_articles(query: str, *, limit: int = 5) -> list[dict]:
    """One search on every channel. A failed fetch is an empty list, never an error on a page load."""
    now = datetime.now(timezone.utc)
    sources = [
        NewsSource(query, "Google News", channel_url("google_news", query)),
        NewsSource(query, "Bing News", channel_url("bing_news", query)),
    ]
    with httpx.Client(timeout=8.0, follow_redirects=True, headers={"User-Agent": _UA}) as client:
        buckets = [
            [item for item in dedupe_articles(_read(client, source)) if is_fresh(item, now)]
            for source in sources
        ]
    return interleave(buckets, limit)


def _read(client: httpx.Client, source: NewsSource) -> list[dict]:
    try:
        response = client.get(source.url)
        response.raise_for_status()
    except httpx.HTTPError:
        logger.warning("pulse news fetch failed for %s on %s", source.topic, source.name)
        return []
    return parse_rss(response.text, source.name)


def _text(node: ElementTree.Element, tag: str) -> str:
    child = node.find(tag)
    if child is None or child.text is None:
        return ""
    return child.text


def _article_url(link: str) -> str:
    """Bing wraps every article in a click-tracking redirect; keep the publisher's own link."""
    parsed = urlparse(link)
    if parsed.hostname and parsed.hostname.endswith("bing.com") and "apiclick" in parsed.path:
        target = parse_qs(parsed.query).get("url", [""])[0]
        if target.startswith(("http://", "https://")):
            return target
    return link


def _source_name(node: ElementTree.Element) -> str:
    """Google uses <source>; Bing uses <News:Source> under a namespace that changes per search."""
    for child in node:
        if child.tag.rsplit("}", 1)[-1].lower() == "source" and child.text:
            name = child.text.strip()
            return name[: -len(" on MSN")] if name.endswith(" on MSN") else name
    return ""


def _published(node: ElementTree.Element) -> datetime | None:
    raw = _text(node, "pubDate")
    if not raw:
        return None
    try:
        stamp = parsedate_to_datetime(raw)
    except (TypeError, ValueError, IndexError):
        return None
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    return stamp
