"""
Search Module - Web search and scraping utilities for lead research
"""

from .providers import SearchProvider, SearchResult, SearchService, search
from .scraper import WebScraper, fetch_page

__all__ = [
    "SearchProvider",
    "SearchResult",
    "SearchService",
    "search",
    "WebScraper",
    "fetch_page",
]
