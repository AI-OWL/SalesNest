"""
Small process-local TTL cache for read-heavy API paths (no Redis required).
"""

from __future__ import annotations

import threading
import time
from typing import Generic, Hashable, Optional, TypeVar

T = TypeVar("T")


class TTLCache(Generic[T]):
    """Thread-safe get/set with fixed TTL seconds."""

    def __init__(self, ttl_seconds: float) -> None:
        self._ttl = ttl_seconds
        self._lock = threading.Lock()
        self._data: dict[Hashable, tuple[float, T]] = {}

    def get(self, key: Hashable) -> Optional[T]:
        now = time.monotonic()
        with self._lock:
            item = self._data.get(key)
            if item is None:
                return None
            expires_at, value = item
            if now >= expires_at:
                del self._data[key]
                return None
            return value

    def set(self, key: Hashable, value: T) -> None:
        expires_at = time.monotonic() + self._ttl
        with self._lock:
            self._data[key] = (expires_at, value)

    def invalidate_prefix(self, prefix: str) -> None:
        """Remove keys where str(key) starts with prefix (for busting families)."""
        with self._lock:
            keys = [k for k in self._data if str(k).startswith(prefix)]
            for k in keys:
                self._data.pop(k, None)

    def clear(self) -> None:
        with self._lock:
            self._data.clear()
