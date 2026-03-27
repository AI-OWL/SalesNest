"""
Instagram public profile — best-effort without auth (often blocked).
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, Optional

import httpx

from app.config import settings

from ..text_utils import truncate_social_text

logger = logging.getLogger(__name__)


class InstagramScraper:
    async def scrape(self, *, handle: Optional[str]) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "available": False,
            "bio": "",
            "captions": [],
            "hashtags": [],
        }
        if not settings.INSTAGRAM_SCRAPE_ENABLED or not handle:
            return out
        h = handle.lstrip("@").strip()
        if not h:
            return out
        try:
            url = f"https://www.instagram.com/{h}/?__a=1&__d=dis"
            async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
                r = await client.get(url, headers={"User-Agent": "SalesNestBot/1.0"})
            if r.status_code != 200:
                return out
            data = (
                r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
            )
            if not isinstance(data, dict):
                return out
            user = data.get("graphql", {}).get("user") or data.get("user") or {}
            bio = user.get("biography") or ""
            out["bio"] = truncate_social_text(str(bio))
            edges = (
                user.get("edge_owner_to_timeline_media", {}).get("edges", [])
                if isinstance(user.get("edge_owner_to_timeline_media"), dict)
                else []
            )
            caps = []
            tags = []
            for e in edges[:30]:
                node = e.get("node", {}) if isinstance(e, dict) else {}
                cap = (
                    node.get("edge_media_to_caption", {})
                    .get("edges", [{}])[0]
                    .get("node", {})
                    .get("text", "")
                )
                if cap:
                    caps.append(truncate_social_text(str(cap)))
                for tag in re.findall(r"#(\w+)", str(cap)):
                    tags.append(tag)
            out["captions"] = caps
            out["hashtags"] = list(dict.fromkeys(tags))[:40]
            out["available"] = bool(out["bio"] or caps)
        except Exception as e:
            logger.warning("instagram_scraper.failed", extra={"error": str(e)})
        return out
