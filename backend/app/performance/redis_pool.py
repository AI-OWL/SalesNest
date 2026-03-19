"""
Shared async Redis client with connection pooling.
"""

from __future__ import annotations

import asyncio
from typing import Any, Optional

from app.config import settings

_redis_client: Optional[Any] = None
_redis_lock = asyncio.Lock()


async def get_redis() -> Any:
    global _redis_client
    if _redis_client is not None:
        return _redis_client

    try:
        import redis.asyncio as redis  # type: ignore
    except ModuleNotFoundError as exc:
        raise RuntimeError("redis dependency is not installed") from exc

    async with _redis_lock:
        if _redis_client is None:
            _redis_client = redis.from_url(
                settings.REDIS_URL,
                encoding="utf-8",
                decode_responses=True,
                max_connections=settings.REDIS_MAX_CONNECTIONS,
                socket_keepalive=True,
                socket_connect_timeout=settings.REDIS_SOCKET_CONNECT_TIMEOUT,
            )
    return _redis_client


async def close_redis() -> None:
    global _redis_client
    if _redis_client is not None:
        await _redis_client.aclose()
        _redis_client = None
