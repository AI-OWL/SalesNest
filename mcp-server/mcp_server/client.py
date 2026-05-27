"""HTTP client for SalesNest internal workplace APIs."""

from __future__ import annotations

from typing import Any, Dict, Optional

import httpx

from .config import api_base_url, service_token


class WorkplaceApiClient:
    def __init__(self) -> None:
        token = service_token()
        if not token:
            raise RuntimeError("SALESNEST_WORKPLACE_SERVICE_TOKEN is not set")
        self._headers = {"X-Service-Token": token}
        self._base = f"{api_base_url()}/api/internal/workplace"
        self._intel_base = f"{api_base_url()}/api/internal/workplace-intelligence"

    async def get_context_pack(
        self,
        *,
        organization_id: str,
        window_start: Optional[str] = None,
        window_end: Optional[str] = None,
        limit: int = 200,
    ) -> Dict[str, Any]:
        params: Dict[str, Any] = {"organization_id": organization_id, "limit": limit}
        if window_start:
            params["window_start"] = window_start
        if window_end:
            params["window_end"] = window_end
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.get(f"{self._base}/context-pack", headers=self._headers, params=params)
            r.raise_for_status()
            return r.json()

    async def get_org_context(self, *, organization_id: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.get(
                f"{self._base}/org-context",
                headers=self._headers,
                params={"organization_id": organization_id},
            )
            r.raise_for_status()
            return r.json()

    async def list_intelligence_runs(
        self,
        *,
        organization_id: str,
        status: Optional[str] = None,
        limit: int = 50,
    ) -> Dict[str, Any]:
        params: Dict[str, Any] = {"organization_id": organization_id, "limit": limit}
        if status:
            params["status"] = status
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.get(f"{self._intel_base}/runs", headers=self._headers, params=params)
            r.raise_for_status()
            return r.json()

    async def get_intelligence_run(
        self, *, organization_id: str, run_id: str
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.get(
                f"{self._intel_base}/runs/{run_id}",
                headers=self._headers,
                params={"organization_id": organization_id},
            )
            r.raise_for_status()
            return r.json()

    async def list_events(
        self,
        *,
        organization_id: str,
        window_start: Optional[str] = None,
        window_end: Optional[str] = None,
        channel_id: Optional[str] = None,
        limit: int = 100,
    ) -> Dict[str, Any]:
        params: Dict[str, Any] = {
            "organization_id": organization_id,
            "limit": limit,
            "offset": 0,
        }
        if window_start:
            params["window_start"] = window_start
        if window_end:
            params["window_end"] = window_end
        if channel_id:
            params["channel_id"] = channel_id
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.get(f"{self._base}/events", headers=self._headers, params=params)
            r.raise_for_status()
            return r.json()

    async def get_thread(
        self, *, organization_id: str, thread_id: str
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.get(
                f"{self._base}/events/thread/{thread_id}",
                headers=self._headers,
                params={"organization_id": organization_id},
            )
            r.raise_for_status()
            return r.json()

    async def list_connections(self, *, organization_id: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.get(
                f"{self._base}/connections",
                headers=self._headers,
                params={"organization_id": organization_id},
            )
            r.raise_for_status()
            return r.json()
