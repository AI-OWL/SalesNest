"""
Search Providers - Multi-provider web search abstraction

Supports:
- Serper.dev (Google SERP results) - Primary
- Brave Search - Fallback
- ZenSERP - Legacy fallback
"""

import logging
from abc import ABC, abstractmethod
from typing import List, Optional

import httpx
from pydantic import BaseModel

from app.config import settings

logger = logging.getLogger(__name__)


# ============================================================================
# Models
# ============================================================================


class SearchResult(BaseModel):
    """A single search result"""

    position: Optional[int] = None
    title: str
    url: str
    snippet: Optional[str] = ""

    def __str__(self) -> str:
        return f"[{self.position}] {self.title}\n{self.url}\n{self.snippet or ''}"


class SearchProviderError(Exception):
    """Exception raised when a search provider encounters an error"""

    def __init__(self, provider: str, message: str, status_code: Optional[int] = None):
        self.provider = provider
        self.message = message
        self.status_code = status_code
        super().__init__(f"{provider}: {message}")


# ============================================================================
# Abstract Base
# ============================================================================


class SearchProvider(ABC):
    """Abstract base class for search providers"""

    @property
    @abstractmethod
    def name(self) -> str:
        """Human-readable provider name"""
        pass

    @abstractmethod
    async def search(self, query: str, max_results: int = 10) -> List[SearchResult]:
        """Execute a search query"""
        pass

    @abstractmethod
    def is_configured(self) -> bool:
        """Check if the provider is properly configured"""
        pass


# ============================================================================
# Serper.dev Provider (Primary)
# ============================================================================


class SerperProvider(SearchProvider):
    """Serper.dev API provider for Google search results - Primary provider"""

    BASE_URL = "https://google.serper.dev/search"

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or getattr(settings, "SERPER_API_KEY", None)

    @property
    def name(self) -> str:
        return "Serper"

    def is_configured(self) -> bool:
        return bool(self.api_key)

    async def search(self, query: str, max_results: int = 10) -> List[SearchResult]:
        if not self.is_configured():
            raise SearchProviderError(self.name, "SERPER_API_KEY not configured")

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    self.BASE_URL,
                    json={
                        "q": query,
                        "num": min(max_results, 100),
                    },
                    headers={
                        "X-API-KEY": self.api_key,
                        "Content-Type": "application/json",
                    },
                )

                if response.status_code != 200:
                    logger.error(f"Serper API error: {response.status_code}")
                    raise SearchProviderError(
                        self.name,
                        f"API returned {response.status_code}",
                        response.status_code,
                    )

                data = response.json()
                organic = data.get("organic", [])

                results = []
                for idx, item in enumerate(organic[:max_results]):
                    results.append(
                        SearchResult(
                            position=item.get("position") or (idx + 1),
                            title=item.get("title") or "",
                            url=item.get("link") or "",
                            snippet=item.get("snippet") or "",
                        )
                    )

                logger.info(f"Serper: {len(results)} results for '{query[:50]}...'")
                return results

        except httpx.TimeoutException:
            raise SearchProviderError(self.name, "Request timed out")
        except httpx.RequestError as e:
            raise SearchProviderError(self.name, f"Request failed: {e}")
        except Exception as e:
            logger.error(f"Serper error: {e}")
            raise SearchProviderError(self.name, str(e))


# ============================================================================
# ZenSERP Provider (Legacy)
# ============================================================================


class ZenSerpProvider(SearchProvider):
    """ZenSERP API provider for Google search results"""

    BASE_URL = "https://app.zenserp.com/api/v2/search"

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or getattr(settings, "ZENSERP_API_KEY", None)

    @property
    def name(self) -> str:
        return "ZenSERP"

    def is_configured(self) -> bool:
        return bool(self.api_key)

    async def search(self, query: str, max_results: int = 10) -> List[SearchResult]:
        if not self.is_configured():
            raise SearchProviderError(self.name, "ZENSERP_API_KEY not configured")

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(
                    self.BASE_URL,
                    params={
                        "apikey": self.api_key,
                        "q": query,
                        "num": str(min(max_results, 100)),
                    },
                )

                if response.status_code != 200:
                    logger.error(f"ZenSERP API error: {response.status_code}")
                    raise SearchProviderError(
                        self.name,
                        f"API returned {response.status_code}",
                        response.status_code,
                    )

                data = response.json()
                organic = data.get("organic", [])

                results = []
                for idx, item in enumerate(organic[:max_results]):
                    results.append(
                        SearchResult(
                            position=item.get("position")
                            or item.get("rank")
                            or (idx + 1),
                            title=item.get("title") or "",
                            url=item.get("url") or "",
                            snippet=item.get("description") or "",
                        )
                    )

                logger.info(f"ZenSERP: {len(results)} results for '{query[:50]}...'")
                return results

        except httpx.TimeoutException:
            raise SearchProviderError(self.name, "Request timed out")
        except httpx.RequestError as e:
            raise SearchProviderError(self.name, f"Request failed: {e}")
        except Exception as e:
            logger.error(f"ZenSERP error: {e}")
            raise SearchProviderError(self.name, str(e))


# ============================================================================
# Brave Search Provider
# ============================================================================


class BraveSearchProvider(SearchProvider):
    """Brave Search API provider"""

    BASE_URL = "https://api.search.brave.com/res/v1/web/search"
    USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or getattr(settings, "BRAVE_API_KEY", None)

    @property
    def name(self) -> str:
        return "Brave"

    def is_configured(self) -> bool:
        return bool(self.api_key)

    async def search(self, query: str, max_results: int = 10) -> List[SearchResult]:
        if not self.is_configured():
            raise SearchProviderError(self.name, "BRAVE_API_KEY not configured")

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(
                    self.BASE_URL,
                    params={
                        "q": query,
                        "count": str(min(max_results, 20)),
                        "country": "us",
                        "search_lang": "en",
                    },
                    headers={
                        "X-Subscription-Token": self.api_key,
                        "User-Agent": self.USER_AGENT,
                        "Accept": "application/json",
                    },
                )

                if response.status_code != 200:
                    logger.error(f"Brave API error: {response.status_code}")
                    raise SearchProviderError(
                        self.name,
                        f"API returned {response.status_code}",
                        response.status_code,
                    )

                data = response.json()
                web_results = data.get("web", {}).get("results", [])

                results = []
                for idx, item in enumerate(web_results[:max_results]):
                    results.append(
                        SearchResult(
                            position=item.get("rank") or (idx + 1),
                            title=item.get("title") or "",
                            url=item.get("url") or "",
                            snippet=item.get("description") or "",
                        )
                    )

                logger.info(f"Brave: {len(results)} results for '{query[:50]}...'")
                return results

        except httpx.TimeoutException:
            raise SearchProviderError(self.name, "Request timed out")
        except httpx.RequestError as e:
            raise SearchProviderError(self.name, f"Request failed: {e}")
        except Exception as e:
            logger.error(f"Brave error: {e}")
            raise SearchProviderError(self.name, str(e))


# ============================================================================
# Search Service (Unified Interface)
# ============================================================================


class SearchService:
    """
    Unified search service with automatic fallback.

    Usage:
        service = SearchService()
        results = await service.search("John Smith LinkedIn")
    """

    def __init__(
        self,
        primary: Optional[SearchProvider] = None,
        fallbacks: Optional[List[SearchProvider]] = None,
    ):
        self.primary = primary or SerperProvider()
        self.fallbacks = (
            fallbacks
            if fallbacks is not None
            else [BraveSearchProvider(), ZenSerpProvider()]
        )

        # Build provider chain
        self._chain: List[SearchProvider] = []
        if self.primary.is_configured():
            self._chain.append(self.primary)
        for fb in self.fallbacks:
            if fb.is_configured():
                self._chain.append(fb)

        if not self._chain:
            logger.warning("No search providers configured!")

    @property
    def available_providers(self) -> List[str]:
        return [p.name for p in self._chain]

    async def search(self, query: str, max_results: int = 10) -> List[SearchResult]:
        """Search with automatic fallback"""
        if not self._chain:
            raise SearchProviderError("SearchService", "No providers configured")

        last_error = None
        for provider in self._chain:
            try:
                logger.debug(f"Trying {provider.name}...")
                return await provider.search(query, max_results)
            except SearchProviderError as e:
                logger.warning(f"{provider.name} failed: {e.message}")
                last_error = e
                continue

        raise SearchProviderError(
            "SearchService", f"All providers failed: {last_error}"
        )


# ============================================================================
# Convenience Functions
# ============================================================================

_search_service: Optional[SearchService] = None


def get_search_service() -> SearchService:
    """Get singleton SearchService"""
    global _search_service
    if _search_service is None:
        _search_service = SearchService()
    return _search_service


async def search(query: str, max_results: int = 10) -> List[SearchResult]:
    """
    Convenience function to search.

    Usage:
        results = await search("John Smith LinkedIn")
    """
    return await get_search_service().search(query, max_results)
