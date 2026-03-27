"""
Coordinates social scrapers with TTL cache, bounded concurrency, and soft failures.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from app.config import settings
from app.models.social_profile import (
    FacebookData,
    InstagramData,
    LinkedInData,
    SocialProfile,
    TextSnippet,
    TwitterData,
    WebData,
)

from .cache import social_scrape_cache
from .scrapers.facebook_scraper import FacebookScraper
from .scrapers.instagram_scraper import InstagramScraper
from .scrapers.linkedin_scraper import LinkedInScraper
from .scrapers.twitter_scraper import TwitterScraper
from .scrapers.web_scraper import WebScraper

logger = logging.getLogger(__name__)


def _li(d: dict) -> LinkedInData:
    return LinkedInData(
        available=bool(d.get("available")),
        headline=d.get("headline") or "",
        current_role=d.get("current_role") or "",
        company=d.get("company") or "",
        past_roles=list(d.get("past_roles") or []),
        skills=list(d.get("skills") or []),
        about=d.get("about") or "",
        recent_posts=list(d.get("recent_posts") or []),
        connection_tier=d.get("connection_tier") or "",
        profile_url=d.get("profile_url") or "",
    )


def _fb(d: dict) -> FacebookData:
    return FacebookData(
        available=bool(d.get("available")),
        posts=list(d.get("posts") or []),
        reactions=dict(d.get("reactions") or {}),
        bio=d.get("bio") or "",
        profile_photo_alt=d.get("profile_photo_alt") or "",
    )


def _tw(d: dict) -> TwitterData:
    return TwitterData(
        available=bool(d.get("available")),
        tweets=list(d.get("tweets") or []),
        retweet_ratio=float(d.get("retweet_ratio") or 0.0),
        reply_ratio=float(d.get("reply_ratio") or 0.0),
        avg_polarity=float(d.get("avg_polarity") or 0.0),
        top_hashtags=list(d.get("top_hashtags") or []),
        emoji_frequency=dict(d.get("emoji_frequency") or {}),
    )


def _ig(d: dict) -> InstagramData:
    return InstagramData(
        available=bool(d.get("available")),
        bio=d.get("bio") or "",
        captions=list(d.get("captions") or []),
        hashtags=list(d.get("hashtags") or []),
    )


def _web(d: dict) -> WebData:
    snips = [
        TextSnippet(source_url=s.get("source_url", ""), text=s.get("text", ""), date=s.get("date"))
        for s in (d.get("snippets") or [])
        if isinstance(s, dict)
    ]
    return WebData(available=bool(d.get("available")), snippets=snips)


class SocialDataAggregator:
    """
    Coordinates all social scrapers. Returns a unified SocialProfile.
    """

    def __init__(self) -> None:
        self._sem = asyncio.Semaphore(max(1, settings.SOCIAL_SCRAPE_CONCURRENCY))
        self._li = LinkedInScraper()
        self._fb = FacebookScraper()
        self._tw = TwitterScraper()
        self._ig = InstagramScraper()
        self._web = WebScraper()

    async def aggregate(
        self,
        lead: Any,
        *,
        location: Optional[str] = None,
        age: Optional[int] = None,
        twitter_handle: Optional[str] = None,
        instagram_handle: Optional[str] = None,
    ) -> SocialProfile:
        def _g(obj: Any, key: str, default: Any = None) -> Any:
            v = getattr(obj, key, None)
            if v is not None and v != "":
                return v
            if isinstance(obj, dict):
                return obj.get(key, default)
            return default

        lead_id = str(_g(lead, "id", "") or "")
        name = _g(lead, "full_name") or ""
        if not name:
            fn = _g(lead, "first_name", "") or ""
            ln = _g(lead, "last_name", "") or ""
            name = f"{fn} {ln}".strip() or "Unknown"
        company = _g(lead, "company_name")
        li_url = _g(lead, "linkedin_url")

        gender_signals: list[str] = []

        async def run_cached(platform: str, coro_factory):
            async with self._sem:

                async def fetch():
                    return await coro_factory()

                try:
                    raw = await social_scrape_cache.get_or_fetch(platform, lead_id, fetch)
                    if isinstance(raw, dict):
                        return raw
                except Exception as e:
                    logger.warning(
                        "social.aggregator.cache_fetch_failed",
                        extra={"platform": platform, "error": str(e)},
                    )
                try:
                    return await coro_factory()
                except Exception as e:
                    logger.warning(
                        "social.aggregator.scrape_failed",
                        extra={"platform": platform, "error": str(e)},
                    )
                    return {}

        async def do_li():
            return await self._li.scrape(
                name=name,
                location=location,
                company=company,
                linkedin_url=li_url,
            )

        async def do_fb():
            return await self._fb.scrape(name=name, location=location)

        async def do_tw():
            return await self._tw.scrape(name=name, location=location, handle=twitter_handle)

        async def do_ig():
            return await self._ig.scrape(handle=instagram_handle)

        async def do_web():
            return await self._web.scrape(name=name, location=location, company=company)

        li_d, fb_d, tw_d, ig_d, web_d = await asyncio.gather(
            run_cached("linkedin", do_li),
            run_cached("facebook", do_fb),
            run_cached("twitter", do_tw),
            run_cached("instagram", do_ig),
            run_cached("web", do_web),
        )

        li_obj = _li(li_d if isinstance(li_d, dict) else {})
        fb_obj = _fb(fb_d if isinstance(fb_d, dict) else {})
        tw_obj = _tw(tw_d if isinstance(tw_d, dict) else {})
        ig_obj = _ig(ig_d if isinstance(ig_d, dict) else {})
        web_obj = _web(web_d if isinstance(web_d, dict) else {})

        if li_obj.about:
            gender_signals.append(f"linkedin_about:{li_obj.about[:200]}")
        if fb_obj.bio:
            gender_signals.append(f"facebook_bio:{fb_obj.bio[:200]}")

        return SocialProfile(
            lead_id=lead_id,
            name=name,
            location=location,
            age=age,
            linkedin=li_obj,
            facebook=fb_obj,
            twitter=tw_obj,
            instagram=ig_obj,
            web=web_obj,
            scraped_at=datetime.utcnow(),
            gender_signals=gender_signals,
        )


def parse_lead_uuid(lead_id: str) -> UUID:
    return UUID(str(lead_id))
