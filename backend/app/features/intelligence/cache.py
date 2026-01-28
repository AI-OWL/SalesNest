"""
Cache Service - In-memory caching for research results

For local development: Uses in-memory dict with TTL
For production: Could be extended to use Supabase/Redis
"""

import hashlib
import logging
from datetime import datetime, timedelta
from typing import Any, Callable, Dict, Optional, TypeVar

from app.config import settings

logger = logging.getLogger(__name__)

T = TypeVar("T")


class CacheEntry:
    """A single cache entry with TTL"""

    def __init__(self, key: str, value: Any, cache_type: str, ttl_hours: int = 168):
        self.key = key
        self.value = value
        self.cache_type = cache_type
        self.created_at = datetime.utcnow()
        self.expires_at = self.created_at + timedelta(hours=ttl_hours)
        self.hit_count = 0

    @property
    def is_expired(self) -> bool:
        return datetime.utcnow() > self.expires_at


class ResearchCache:
    """
    In-memory cache for research results.

    Usage:
        cache = ResearchCache()

        # Simple get/set
        cache.set("query", "search", results)
        cached = cache.get("query", "search")

        # Get-or-fetch pattern
        result = await cache.get_or_fetch(
            "query",
            "search",
            fetch_fn=lambda: api.search(query)
        )
    """

    def __init__(self, default_ttl_hours: int = 168):  # 7 days default
        self._cache: Dict[str, CacheEntry] = {}
        self.default_ttl = default_ttl_hours
        self._cleanup_counter = 0

    def _make_key(self, query: str, cache_type: str) -> str:
        """Generate cache key from query and type"""
        combined = f"{cache_type}:{query}"
        return hashlib.sha256(combined.encode()).hexdigest()[:32]

    def _cleanup(self) -> None:
        """Remove expired entries periodically"""
        self._cleanup_counter += 1
        if self._cleanup_counter >= 100:
            expired = [k for k, v in self._cache.items() if v.is_expired]
            for k in expired:
                del self._cache[k]
            if expired:
                logger.debug(f"Cleaned {len(expired)} expired cache entries")
            self._cleanup_counter = 0

    def get(self, query: str, cache_type: str) -> Optional[Any]:
        """Get cached value"""
        self._cleanup()
        key = self._make_key(query, cache_type)
        entry = self._cache.get(key)

        if entry is None:
            return None

        if entry.is_expired:
            del self._cache[key]
            return None

        entry.hit_count += 1
        logger.debug(f"Cache hit ({cache_type}): {query[:40]}...")
        return entry.value

    def set(
        self, query: str, cache_type: str, value: Any, ttl_hours: Optional[int] = None
    ) -> None:
        """Store value in cache"""
        key = self._make_key(query, cache_type)
        self._cache[key] = CacheEntry(
            key=key,
            value=value,
            cache_type=cache_type,
            ttl_hours=ttl_hours or self.default_ttl,
        )
        logger.debug(f"Cached ({cache_type}): {query[:40]}...")

    async def get_or_fetch(
        self,
        query: str,
        cache_type: str,
        fetch_fn: Callable[[], T],
        ttl_hours: Optional[int] = None,
    ) -> T:
        """Get from cache or fetch if not present"""
        cached = self.get(query, cache_type)
        if cached is not None:
            return cached

        # Fetch fresh data
        import asyncio

        if asyncio.iscoroutinefunction(fetch_fn):
            result = await fetch_fn()
        else:
            result = fetch_fn()

        self.set(query, cache_type, result, ttl_hours)
        return result

    def clear(self) -> int:
        """Clear all entries, return count"""
        count = len(self._cache)
        self._cache.clear()
        return count

    def stats(self) -> Dict[str, Any]:
        """Get cache statistics"""
        by_type: Dict[str, int] = {}
        hits = 0
        for entry in self._cache.values():
            by_type[entry.cache_type] = by_type.get(entry.cache_type, 0) + 1
            hits += entry.hit_count

        return {
            "total_entries": len(self._cache),
            "by_type": by_type,
            "total_hits": hits,
        }


# Singleton
_cache: Optional[ResearchCache] = None


def get_cache() -> ResearchCache:
    """Get singleton ResearchCache"""
    global _cache
    if _cache is None:
        _cache = ResearchCache()
    return _cache
