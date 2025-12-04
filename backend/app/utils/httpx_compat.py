"""
Compatibility helpers for httpx versions that don't yet accept the newer
`proxy=` keyword Supabase expects.
"""
from __future__ import annotations

import inspect
from typing import Any

import httpx


def ensure_proxy_keyword_support() -> None:
    """
    Supabase >=2.x instantiates httpx.SyncClient with the `proxy` kwarg.
    Older httpx releases (<0.28) only accept `proxies`, which triggers a
    TypeError during application startup when developers have an older
    global Python installation.

    This helper monkey patches httpx.Client/SyncClient at import-time so
    that both signatures are supported. Newer httpx versions already accept
    `proxy`, so the patch is a no-op there.
    """
    client_init = inspect.signature(httpx.Client.__init__)

    if "proxy" in client_init.parameters:
        return

    original_client = httpx.Client

    class ProxyCompatibleClient(original_client):  # type: ignore[misc]
        def __init__(self, *args: Any, proxy: Any = None, **kwargs: Any) -> None:
            if proxy is not None and "proxies" not in kwargs:
                kwargs["proxies"] = proxy
            super().__init__(*args, **kwargs)

    httpx.Client = ProxyCompatibleClient  # type: ignore[assignment]
    httpx.SyncClient = ProxyCompatibleClient  # type: ignore[attr-defined]
