"""Minimal RSS fetch. No card is stored from this module."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from xml.etree import ElementTree

import httpx

from .algorithms import strip_html
from .catalog import rss_urls, search_url

logger = logging.getLogger(__name__)

_UA = "SalesNestPulse/1.0"


def parse_rss(xml_text: str, source_name: str) -> list[dict]:
    try:
        root = ElementTree.fromstring(xml_text)
    except ElementTree.ParseError:
        return []
    articles = []
    for node in root.iter("item"):
        title = strip_html(_text(node, "title"))
        link = _text(node, "link").strip()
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


def dedupe_articles(articles: list[dict]) -> list[dict]:
    seen = set()
    unique = []
    for article in articles:
        url = (article.get("url") or "").strip()
        if not url or url in seen:
            continue
        seen.add(url)
        unique.append(article)
    return unique


def fetch_industry_articles(industry: str, *, limit: int = 18, per_topic: int = 3) -> list[dict]:
    """A few articles from every topic, so one busy search cannot fill the whole industry feed."""
    urls = rss_urls(industry)
    if not urls:
        return []
    found: list[dict] = []
    with httpx.Client(timeout=8.0, follow_redirects=True, headers={"User-Agent": _UA}) as client:
        for keyword, url in urls:
            try:
                response = client.get(url)
                response.raise_for_status()
            except httpx.HTTPError:
                logger.warning("pulse rss failed for %s", keyword)
                continue
            seen = {item.get("url") for item in found}
            fresh = [
                item
                for item in dedupe_articles(parse_rss(response.text, "Google News"))
                if item.get("url") not in seen
            ]
            found.extend({**item, "topic": keyword} for item in fresh[:per_topic])
    return dedupe_articles(found)[:limit]


def fetch_query_articles(query: str, *, limit: int = 5) -> list[dict]:
    """One Google News search. A failed fetch is an empty list, never an error on a page load."""
    try:
        with httpx.Client(
            timeout=8.0, follow_redirects=True, headers={"User-Agent": _UA}
        ) as client:
            response = client.get(search_url(query))
            response.raise_for_status()
    except httpx.HTTPError:
        logger.warning("pulse news fetch failed for %s", query)
        return []
    return dedupe_articles(parse_rss(response.text, "Google News"))[:limit]


def _text(node: ElementTree.Element, tag: str) -> str:
    child = node.find(tag)
    if child is None or child.text is None:
        return ""
    return child.text


def _source_name(node: ElementTree.Element) -> str:
    source = node.find("source")
    if source is not None and source.text:
        return source.text.strip()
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
