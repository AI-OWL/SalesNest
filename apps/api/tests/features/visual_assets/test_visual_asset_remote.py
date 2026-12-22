import socket

import pytest

from app.features.visual_assets import remote


def _resolve_to(monkeypatch, ip: str):
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *a, **k: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 443))],
    )


@pytest.mark.parametrize(
    "url",
    [
        "http://example.com/a.glb",
        "ftp://example.com/a.glb",
        "https://user:pw@example.com/a.glb",
        "https://example.com:8443/a.glb",
        "file:///etc/passwd",
    ],
)
def test_rejects_non_public_https_shapes(url, monkeypatch):
    _resolve_to(monkeypatch, "93.184.216.34")
    with pytest.raises(ValueError):
        remote._check_url(url)


@pytest.mark.parametrize(
    "ip", ["127.0.0.1", "10.0.0.5", "192.168.1.2", "169.254.169.254", "::1", "fd00::1"]
)
def test_rejects_private_addresses(ip, monkeypatch):
    _resolve_to(monkeypatch, ip)
    with pytest.raises(ValueError, match="private"):
        remote._check_url("https://internal.example/a.glb")


def test_accepts_public_https(monkeypatch):
    _resolve_to(monkeypatch, "93.184.216.34")
    assert remote._check_url("https://cdn.example.com/a.glb").startswith("https://")
