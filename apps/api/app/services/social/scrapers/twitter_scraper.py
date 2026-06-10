"""
Twitter/X via configurable Nitter mirror (no auth). Best-effort HTML parse.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional
from urllib.parse import quote_plus

import httpx

from app.config import settings

from ..text_utils import truncate_social_text

logger = logging.getLogger(__name__)


class TwitterScraper:
    async def scrape(
        self, *, name: str, location: Optional[str], handle: Optional[str]
    ) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "available": False,
            "tweets": [],
            "retweet_ratio": 0.0,
            "reply_ratio": 0.0,
            "avg_polarity": 0.0,
            "top_hashtags": [],
            "emoji_frequency": {},
        }
        base = settings.NITTER_BASE_URL.rstrip("/")
        try:
            q = f"from:{handle.lstrip('@')}" if handle else f"{name} {location or ''}"
            url = f"{base}/search?f=tweets&q={quote_plus(q)}"
            async with httpx.AsyncClient(timeout=25.0, follow_redirects=True) as client:
                r = await client.get(
                    url,
                    headers={"User-Agent": "SalesNestBot/1.0 (research)"},
                )
            if r.status_code != 200:
                return out
            html = r.text
            # Tweet text in .tweet-content or timeline-item-body (varies by nitter fork)
            chunks = re.findall(
                r'class="tweet-content[^"]*"[^>]*>([^<]{10,500})',
                html,
                re.I,
            )
            if not chunks:
                chunks = re.findall(r"<p[^>]*dir=\"auto\"[^>]*>([^<]{10,500})</p>", html)
            tweets: List[str] = [
                truncate_social_text(re.sub(r"<[^>]+>", "", t)) for t in chunks[:100]
            ]
            if not tweets:
                return out
            out["available"] = True
            out["tweets"] = tweets
            rt = sum(1 for t in tweets if t.lower().startswith("rt @"))
            out["retweet_ratio"] = round(rt / max(1, len(tweets)), 3)
            hashtags: Dict[str, int] = {}
            for t in tweets:
                for h in re.findall(r"#(\w+)", t):
                    hashtags[h] = hashtags.get(h, 0) + 1
            out["top_hashtags"] = sorted(hashtags, key=lambda x: hashtags[x], reverse=True)[:15]
        except Exception as e:
            logger.warning("twitter_scraper.failed", extra={"error": str(e)})
        return out
