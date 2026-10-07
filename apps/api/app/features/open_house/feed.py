"""MLS feed port. No URL, no response, or an error all mean the status is unverifiable."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx

from app.core.config import settings

from .catalog import FACT_GROUPS


@dataclass
class FeedFact:
    field_group: str
    field_key: str
    field_value: str


@dataclass
class FeedSnapshot:
    status: str
    open_house_authorized: bool = False
    raw: dict[str, Any] | None = None
    facts: list[FeedFact] = field(default_factory=list)


class MlsFeed(Protocol):
    async def fetch(self, mls_id: str | None, feed_source: str | None) -> FeedSnapshot | None: ...


def parse_feed_payload(payload: dict[str, Any]) -> FeedSnapshot:
    facts: list[FeedFact] = []
    for item in payload.get("facts") or []:
        if not isinstance(item, dict):
            continue
        group = str(item.get("field_group") or "")
        key = str(item.get("field_key") or "").strip()
        value = item.get("field_value")
        if group not in FACT_GROUPS or not key or value is None:
            continue
        facts.append(FeedFact(field_group=group, field_key=key, field_value=str(value)))
    status = str(payload.get("status") or "unavailable")
    return FeedSnapshot(
        status=status,
        open_house_authorized=bool(payload.get("open_house_authorized")),
        raw=payload,
        facts=facts,
    )


class SettingsMlsFeed:
    """HTTP feed when OPEN_HOUSE_MLS_FEED_URL is set. Otherwise the check cannot be made."""

    async def fetch(self, mls_id: str | None, feed_source: str | None) -> FeedSnapshot | None:
        url = (settings.OPEN_HOUSE_MLS_FEED_URL or "").strip()
        if not url or not (mls_id or "").strip():
            return None
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    url,
                    params={"mls_id": mls_id, "feed_source": feed_source or ""},
                )
        except httpx.HTTPError:
            return None
        if response.status_code >= 400:
            return FeedSnapshot(status="unavailable", raw={"http_status": response.status_code})
        try:
            payload = response.json()
        except ValueError:
            return FeedSnapshot(status="unavailable", raw={"error": "feed response was not json"})
        if not isinstance(payload, dict):
            return FeedSnapshot(
                status="unavailable", raw={"error": "feed response was not an object"}
            )
        return parse_feed_payload(payload)
