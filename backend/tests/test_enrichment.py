import asyncio
import os

from dotenv import load_dotenv

load_dotenv("/Users/nandinigadkol/Ai_Owl/SalesNest/backend/.env")

# Monkey-patch SearchService to use Brave only with rate limiting
from app.features.intelligence.search import providers as _providers

_orig_init = _providers.SearchService.__init__


def _brave_only_init(self, primary=None, fallbacks=None):
    brave = _providers.BraveSearchProvider()
    _orig_init(self, primary=brave, fallbacks=[])
    self._rate_limit_delay = 2.0  # 2 seconds between searches


_providers.SearchService.__init__ = _brave_only_init

# Patch search to add delay
_orig_search = _providers.SearchService.search


async def _slow_search(self, query, max_results=10):
    await asyncio.sleep(2.0)
    return await _orig_search(self, query, max_results)


_providers.SearchService.search = _slow_search

# Reset singleton so our patched version is used
_providers._search_service = None

from app.features.hatch_ai.deep_enrichment import (
    OnboardingContext,
    review_agent,
    search_agent,
    web_agent,
)


async def main():
    company = "Gong"
    website = "https://www.gong.io"

    print(f"Testing pipeline for {company}...\n")

    print("=== Phase 1: WebAgent + ReviewAgent ===")
    web_result, review_result = await asyncio.gather(
        web_agent(website, company),
        review_agent(company, website),
    )

    print(f"\nWebAgent: {'✅' if web_result.success else '❌'} ({web_result.duration_ms}ms)")
    if web_result.success:
        print("  company_description:", web_result.fields.get("company_description", "")[:100])
        print("  prospect_roles:", web_result.fields.get("prospect_roles", []))
        print("  confidence:", web_result.confidence)

    print(
        f"\nReviewAgent: {'✅' if review_result.success else '❌'} ({review_result.duration_ms}ms)"
    )
    if review_result.success:
        print("  common_objections:", review_result.fields.get("common_objections", []))
        print("  competitor_mentions:", review_result.fields.get("competitor_mentions", []))
        print("  buyer_language:", review_result.fields.get("buyer_language", []))
    else:
        print("  Error:", review_result.error)

    print("\n=== Phase 2: SearchAgent ===")
    search_result = await search_agent(company, "B2B SaaS", website)

    print(
        f"\nSearchAgent: {'✅' if search_result.success else '❌'} ({search_result.duration_ms}ms)"
    )
    if search_result.success:
        print("  recent_news:", search_result.fields.get("recent_news", []))
        print("  hiring_signals:", search_result.fields.get("hiring_signals", []))
        print("  sales_methodology:", search_result.fields.get("sales_methodology", "")[:100])
    else:
        print("  Error:", search_result.error)

    print("\n=== DONE ===")


if __name__ == "__main__":
    asyncio.run(main())
