import pytest

from app.models.social_profile import SocialProfile
from app.services.social.aggregator import SocialDataAggregator

_EMPTY_LI = {
    "available": False,
    "headline": "",
    "current_role": "",
    "company": "",
    "past_roles": [],
    "skills": [],
    "about": "",
    "recent_posts": [],
    "connection_tier": "",
    "profile_url": "",
}
_EMPTY_FB = {"available": False, "posts": [], "reactions": {}, "bio": "", "profile_photo_alt": ""}
_EMPTY_TW = {
    "available": False,
    "tweets": [],
    "retweet_ratio": 0.0,
    "reply_ratio": 0.0,
    "avg_polarity": 0.0,
    "top_hashtags": [],
    "emoji_frequency": {},
}
_EMPTY_IG = {"available": False, "bio": "", "captions": [], "hashtags": []}
_EMPTY_WEB = {"available": False, "snippets": []}


class _Lead:
    id = "00000000-0000-0000-0000-000000000001"
    full_name = "Test User"
    first_name = "Test"
    last_name = "User"
    company_name = "Acme"
    job_title = "VP"
    linkedin_url = None


@pytest.mark.asyncio
async def test_aggregator_returns_social_profile(monkeypatch):
    agg = SocialDataAggregator()

    async def li(**kwargs):
        return dict(_EMPTY_LI)

    async def fb(**kwargs):
        return dict(_EMPTY_FB)

    async def tw(**kwargs):
        return dict(_EMPTY_TW)

    async def ig(**kwargs):
        return dict(_EMPTY_IG)

    async def web(**kwargs):
        return dict(_EMPTY_WEB)

    monkeypatch.setattr(agg._li, "scrape", li)
    monkeypatch.setattr(agg._fb, "scrape", fb)
    monkeypatch.setattr(agg._tw, "scrape", tw)
    monkeypatch.setattr(agg._ig, "scrape", ig)
    monkeypatch.setattr(agg._web, "scrape", web)

    async def passthrough(platform, lead_id, fetch_fn):
        return await fetch_fn()

    monkeypatch.setattr(
        "app.services.social.aggregator.social_scrape_cache",
        type("C", (), {"get_or_fetch": staticmethod(passthrough)})(),
    )

    profile = await agg.aggregate(_Lead())
    assert isinstance(profile, SocialProfile)
    assert profile.name == "Test User"
