"""Industry news sources. Unlisted industries get no feed."""

from __future__ import annotations

import re
from urllib.parse import quote_plus

MARKET_CATEGORIES = ("rate_price", "competitor", "regulatory", "sentiment_news", "seasonal_demand")
STORE_CATEGORIES = (
    "objection_trend",
    "whats_working",
    "inventory_promo",
    "floor_activity",
    "team_momentum",
)
STORE_SOURCE_TYPES = (
    "call_capture",
    "outcome_graph",
    "floor_feed",
    "inventory_system",
    "kpi_rollup",
)

CATEGORY_LABELS = {
    "rate_price": "Rates and prices",
    "competitor": "Competitors",
    "regulatory": "Rules",
    "sentiment_news": "Market talk",
    "seasonal_demand": "Season",
    "objection_trend": "Objections",
    "whats_working": "What's working",
    "inventory_promo": "The lot",
    "floor_activity": "The floor",
    "team_momentum": "Momentum",
}

# Config, not application branches. Add a block here to cover another industry.
INDUSTRY_SOURCE_CONFIG = {
    "automotive": {
        "keywords": ["auto loan rates", "used car prices", "EV tax credit", "auto dealership"],
        "sources": ["rss:google_news"],
    },
    "real_estate": {
        "keywords": ["mortgage rate", "housing inventory", "existing home sales"],
        "sources": ["rss:google_news"],
    },
    # SalesNest-style companies: AI, SaaS, IT, and learning platforms.
    "software": {
        "keywords": [
            "enterprise AI",
            "SaaS industry",
            "AI sales tools",
            "sales enablement",
            "learning management system",
            "IT spending",
        ],
        "sources": ["rss:google_news"],
    },
}

_SOFTWARE = re.compile(
    r"\b(saas|software|ai|artificial intelligence|machine learning|lms|e-?learning|edtech|ed tech|"
    r"it services|information technology|tech|technology|sales enablement|cloud)\b"
)

_RSS = "https://news.google.com/rss/search?q={query}&hl=en-US&gl=US&ceid=US:en"


def industry_config_key(raw: str | None) -> str | None:
    """Map a Company Information industry onto a configured feed. Unknown stays unset."""
    text = " ".join((raw or "").strip().lower().split())
    if not text:
        return None
    if text in INDUSTRY_SOURCE_CONFIG:
        return text
    if re.search(r"\b(automotive|automobile)\b", text) or text in {
        "auto",
        "auto dealer",
        "car dealer",
    }:
        return "automotive"
    if text.startswith("auto ") or text.startswith("car dealer"):
        return "automotive"
    if re.search(r"\b(real estate|realtor)\b", text) or text == "mortgage":
        return "real_estate"
    if _SOFTWARE.search(text):
        return "software"
    return None


def source_config(industry: str | None) -> dict | None:
    """Configured block, or a search on the industry's own words. Only a blank industry has no feed."""
    key = industry_config_key(industry)
    if key is not None:
        return INDUSTRY_SOURCE_CONFIG.get(key)
    text = " ".join((industry or "").strip().split())[:80]
    if not text:
        return None
    return {"keywords": [f"{text} industry", f"{text} market"], "sources": ["rss:google_news"]}


def rss_urls(industry: str | None) -> list[tuple[str, str]]:
    block = source_config(industry)
    if not block:
        return []
    return [(keyword, search_url(keyword)) for keyword in block["keywords"]]


def search_url(query: str, *, days: int = 7) -> str:
    return _RSS.format(query=quote_plus(f"{query} when:{days}d"))
