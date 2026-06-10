"""
TTL cache for social scrapers: Redis when REDIS_URL is set, else in-process.
Keys: social:{platform}:{lead_id}
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any, Awaitable, Callable, Optional, TypeVar

from app.config import settings

logger = logging.getLogger(__name__)

T = TypeVar("T")

_redis_client = None


def _get_redis():
    global _redis_client
    if _redis_client is not False and settings.REDIS_URL:
        try:
            import redis  # type: ignore

            if _redis_client is None:
                _redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
            return _redis_client
        except Exception as e:
            logger.warning("social.cache.redis_unavailable", extra={"error": str(e)})
            _redis_client = False
    return None


class SocialScrapeCache:
    def __init__(self) -> None:
        self._ttl_sec = max(60, int(settings.SOCIAL_SCRAPE_CACHE_TTL_HOURS * 3600))
        self._memory: dict[str, tuple[float, str]] = {}

    def _key(self, platform: str, lead_id: str) -> str:
        return f"social:{platform}:{lead_id}"

    async def get_json(self, platform: str, lead_id: str) -> Optional[Any]:
        k = self._key(platform, lead_id)
        r = _get_redis()
        if r:
            try:

                def _g():
                    return r.get(k)

                raw = await asyncio.to_thread(_g)
                if raw:
                    return json.loads(raw)
            except Exception as e:
                logger.debug("social.cache.redis_get_failed", extra={"error": str(e)})
        now = time.time()
        ent = self._memory.get(k)
        if ent and ent[0] > now:
            try:
                return json.loads(ent[1])
            except json.JSONDecodeError:
                return None
        if ent:
            self._memory.pop(k, None)
        return None

    async def set_json(self, platform: str, lead_id: str, value: Any) -> None:
        k = self._key(platform, lead_id)
        payload = json.dumps(value, default=str)
        r = _get_redis()
        if r:
            try:

                def _s():
                    r.setex(k, self._ttl_sec, payload)

                await asyncio.to_thread(_s)
                return
            except Exception as e:
                logger.debug("social.cache.redis_set_failed", extra={"error": str(e)})
        self._memory[k] = (time.time() + self._ttl_sec, payload)

    async def get_or_fetch(
        self,
        platform: str,
        lead_id: str,
        fetch_fn: Callable[[], Awaitable[T]],
    ) -> T:
        cached = await self.get_json(platform, lead_id)
        if cached is not None:
            return cached  # type: ignore[return-value]
        result = await fetch_fn()
        try:
            await self.set_json(platform, lead_id, result)
        except TypeError:
            # non-serializable — skip cache
            pass
        return result


social_scrape_cache = SocialScrapeCache()
