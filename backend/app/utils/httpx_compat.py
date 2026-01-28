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

    This helper monkey patches httpx.Client/SyncClient/AsyncClient at import-time so
    that both signatures are supported. Newer httpx versions already accept
    `proxy`, so the patch is a no-op there.
    """
    # Import httpx module explicitly to avoid scoping issues
    import httpx as httpx_module

    # Check if httpx already supports proxy parameter
    try:
        client_init = inspect.signature(httpx_module.Client.__init__)
        if "proxy" in client_init.parameters:
            # Already supported, no patch needed
            return
    except Exception:
        pass

    # Store original classes
    _original_client = httpx_module.Client
    _original_async_client = httpx_module.AsyncClient

    # SyncClient might be an alias for Client or in _client module
    try:
        import httpx._client as httpx_client_module

        _original_sync_client = getattr(
            httpx_client_module, "SyncClient", _original_client
        )
    except (ImportError, AttributeError):
        _original_sync_client = _original_client

    # Create wrapper classes that handle both proxy and proxies
    class ProxyCompatibleClient(_original_client):  # type: ignore[misc]
        def __init__(self, *args: Any, proxy: Any = None, **kwargs: Any) -> None:
            # Convert proxy to proxies if needed (for older httpx)
            if proxy is not None and "proxies" not in kwargs:
                kwargs["proxies"] = proxy
            # Always remove proxy from kwargs since older httpx doesn't accept it
            if "proxy" in kwargs:
                del kwargs["proxy"]
            super().__init__(*args, **kwargs)

    class ProxyCompatibleSyncClient(_original_sync_client):  # type: ignore[misc]
        def __init__(self, *args: Any, proxy: Any = None, **kwargs: Any) -> None:
            # Convert proxy to proxies if needed (for older httpx)
            if proxy is not None and "proxies" not in kwargs:
                kwargs["proxies"] = proxy
            # Always remove proxy from kwargs since older httpx doesn't accept it
            if "proxy" in kwargs:
                del kwargs["proxy"]
            super().__init__(*args, **kwargs)

    class ProxyCompatibleAsyncClient(_original_async_client):  # type: ignore[misc]
        def __init__(self, *args: Any, proxy: Any = None, **kwargs: Any) -> None:
            # Convert proxy to proxies if needed (for older httpx)
            if proxy is not None and "proxies" not in kwargs:
                kwargs["proxies"] = proxy
            # Always remove proxy from kwargs since older httpx doesn't accept it
            if "proxy" in kwargs:
                del kwargs["proxy"]
            super().__init__(*args, **kwargs)

    # Apply patches to httpx module
    httpx_module.Client = ProxyCompatibleClient  # type: ignore[assignment]
    httpx_module.AsyncClient = ProxyCompatibleAsyncClient  # type: ignore[attr-defined]

    # Patch SyncClient if it exists, otherwise create alias
    if hasattr(httpx_module, "SyncClient"):
        httpx_module.SyncClient = ProxyCompatibleSyncClient  # type: ignore[attr-defined]
    else:
        # Create SyncClient as alias to Client if it doesn't exist
        httpx_module.SyncClient = ProxyCompatibleSyncClient  # type: ignore[attr-defined]

    # Also patch the classes in case they're imported directly from _client
    try:
        import httpx._client as httpx_client_module

        httpx_client_module.Client = ProxyCompatibleClient  # type: ignore[assignment]
        if hasattr(httpx_client_module, "SyncClient"):
            httpx_client_module.SyncClient = ProxyCompatibleSyncClient  # type: ignore[assignment]
        httpx_client_module.AsyncClient = ProxyCompatibleAsyncClient  # type: ignore[assignment]
    except (ImportError, AttributeError):
        pass
