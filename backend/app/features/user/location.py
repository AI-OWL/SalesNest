"""IP-based city/state (ip-api.com, free tier)."""

from __future__ import annotations

import logging

import httpx

logger = logging.getLogger(__name__)


async def detect_user_location_from_ip(ip_address: str | None) -> str | None:
    """
    Returns 'City, State' or None.
    """
    if not ip_address or ip_address in ("127.0.0.1", "::1", "localhost"):
        return None
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(
                f"http://ip-api.com/json/{ip_address}",
                params={"fields": "city,regionName,status"},
            )
            data = resp.json()
            if data.get("status") == "success":
                city = data.get("city") or ""
                region = data.get("regionName") or ""
                if city and region:
                    return f"{city}, {region}"
                return city or region or None
    except Exception as e:
        logger.debug("ip geolocation failed: %s", e)
    return None
