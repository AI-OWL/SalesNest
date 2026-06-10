"""
Facebook public search via Playwright (optional). Fails gracefully if unavailable.
"""

from __future__ import annotations

import asyncio
import logging
import random
import re
from typing import Any, Dict, Optional
from urllib.parse import quote_plus

from app.config import settings

from ..text_utils import truncate_social_text

logger = logging.getLogger(__name__)


class FacebookScraper:
    async def scrape(self, *, name: str, location: Optional[str]) -> Dict[str, Any]:
        empty: Dict[str, Any] = {
            "available": False,
            "posts": [],
            "reactions": {},
            "bio": "",
            "profile_photo_alt": "",
        }
        if not settings.FACEBOOK_SCRAPE_ENABLED:
            return empty
        try:
            from playwright.async_api import async_playwright  # type: ignore
        except ImportError:
            logger.info("facebook_scraper.playwright_missing")
            return empty

        slug = re.sub(r"[^a-z0-9]+", ".", name.lower().strip()).strip(".")
        q = quote_plus(name + (f" {location}" if location else ""))

        try:
            async with async_playwright() as p:
                browser = await p.chromium.launch(headless=settings.PLAYWRIGHT_HEADLESS)
                context = await browser.new_context(user_agent="SalesNestBot/1.0 (research)")
                page = await context.new_page()
                try:
                    await asyncio.sleep(random.uniform(1.0, 3.0))
                    url = f"https://www.facebook.com/public/{slug}"
                    await page.goto(url, wait_until="domcontentloaded", timeout=25_000)
                    await asyncio.sleep(random.uniform(1.0, 2.0))
                    text = await page.inner_text("body")
                    if "login" in text.lower() and "email" in text.lower():
                        await browser.close()
                        return empty
                    posts = re.findall(r"(?m)^.{20,500}$", text)
                    posts = [truncate_social_text(p) for p in posts[:30]]
                    empty["posts"] = posts
                    empty["bio"] = truncate_social_text(text[:500])
                    empty["available"] = bool(posts)
                finally:
                    await browser.close()
        except Exception as e:
            logger.warning("facebook_scraper.failed", extra={"error": str(e)})
        return empty
