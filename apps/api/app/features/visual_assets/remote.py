"""Fetch a model from a public HTTPS URL (model libraries, your CDN) without SSRF.

Rules: https only, every resolved address must be public, redirects are re-checked hop by
hop, body is streamed with a hard byte cap. Sync httpx; call from a threadpool.
"""

from __future__ import annotations

import ipaddress
import socket
from typing import Optional
from urllib.parse import urljoin, urlparse

import httpx

_MAX_REDIRECTS = 3
_TIMEOUT = httpx.Timeout(120.0, connect=10.0)


def _public_host(host: str) -> None:
    try:
        infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
    except socket.gaierror as e:
        raise ValueError("That link's server could not be found.") from e
    if not infos:
        raise ValueError("That link's server could not be found.")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if not ip.is_global or ip.is_multicast:
            raise ValueError("That link points to a private network address.")


def check_public_https_url(url: str, *, what: str = "file") -> str:
    """Return a normalized public https URL, or raise ValueError."""
    parsed = urlparse((url or "").strip())
    if parsed.scheme != "https" or not parsed.hostname:
        raise ValueError(f"Use a public https:// link to a {what}.")
    if parsed.username or parsed.password:
        raise ValueError("Links with embedded credentials are not supported.")
    if parsed.port not in (None, 443):
        raise ValueError("Use a standard https:// link (port 443).")
    _public_host(parsed.hostname)
    return parsed.geturl()


def _check_url(url: str) -> str:
    return check_public_https_url(url, what=".glb file")


def fetch_public_file(url: str, *, max_bytes: int, accept: Optional[str] = None) -> bytes:
    """Download ``url`` (≤ ``max_bytes``). Raises ``ValueError`` with a user-facing message."""
    current = _check_url(url)
    headers = {"Accept": accept or "*/*", "User-Agent": "SalesNest-asset-import/1.0"}
    with httpx.Client(timeout=_TIMEOUT, follow_redirects=False) as client:
        for _ in range(_MAX_REDIRECTS + 1):
            with client.stream("GET", current, headers=headers) as r:
                if r.is_redirect:
                    location = r.headers.get("location") or ""
                    current = _check_url(urljoin(current, location))
                    continue
                if r.status_code >= 400:
                    raise ValueError(f"The link returned an error ({r.status_code}).")
                declared = r.headers.get("content-length")
                if declared and declared.isdigit() and int(declared) > max_bytes:
                    raise ValueError(f"The file is over {max_bytes // (1024 * 1024)} MB.")
                buf = bytearray()
                for chunk in r.iter_bytes():
                    buf.extend(chunk)
                    if len(buf) > max_bytes:
                        raise ValueError(f"The file is over {max_bytes // (1024 * 1024)} MB.")
                return bytes(buf)
    raise ValueError("The link redirected too many times.")
