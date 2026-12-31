"""Sync HTTP client for route tests. starlette 0.35's TestClient predates httpx 0.28."""

from __future__ import annotations

import asyncio

import httpx
from fastapi import FastAPI


class AsgiClient:
    def __init__(self, app: FastAPI) -> None:
        self.app = app

    def _send(self, method: str, url: str, **kwargs) -> httpx.Response:
        async def go() -> httpx.Response:
            transport = httpx.ASGITransport(app=self.app)
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                return await client.request(method, url, **kwargs)

        return asyncio.run(go())

    def get(self, url: str) -> httpx.Response:
        return self._send("GET", url)

    def post(self, url: str, json=None) -> httpx.Response:
        return self._send("POST", url, json=json)

    def put(self, url: str, json=None) -> httpx.Response:
        return self._send("PUT", url, json=json)

    def patch(self, url: str, json=None) -> httpx.Response:
        return self._send("PATCH", url, json=json)

    def delete(self, url: str) -> httpx.Response:
        return self._send("DELETE", url)
