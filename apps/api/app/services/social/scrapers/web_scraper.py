"""
Targeted web search + view_page (same stack as ResearchOrchestrator tools).
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from app.features.intelligence.search import fetch_page, search

from ..text_utils import truncate_social_text

logger = logging.getLogger(__name__)


class WebScraper:
    async def scrape(
        self,
        *,
        name: str,
        location: Optional[str],
        company: Optional[str],
    ) -> Dict[str, Any]:
        out: Dict[str, Any] = {"available": False, "snippets": []}
        queries = [
            f'"{name}" "{location or ""}" interview OR quote OR opinion'.strip(),
            f'"{name}" "{company or ""}" review OR comments'.strip(),
            f'"{name}" blog OR article OR podcast',
        ]
        urls: List[str] = []
        try:
            for q in queries:
                if len(urls) >= 5:
                    break
                try:
                    res = await search(q, max_results=5)
                except Exception as e:
                    logger.debug("web_scraper.search_failed", extra={"error": str(e)})
                    continue
                for r in res:
                    if r.url and r.url not in urls:
                        urls.append(r.url)
                    if len(urls) >= 5:
                        break
            snippets: List[Dict[str, Any]] = []
            for u in urls[:5]:
                try:
                    page = await fetch_page(u)
                except Exception as e:
                    logger.debug("web_scraper.fetch_failed", extra={"url": u, "error": str(e)})
                    continue
                if not page:
                    continue
                for para in re.split(r"\n{2,}", page):
                    if name.split()[0].lower() in para.lower() and len(para) > 80:
                        snippets.append(
                            {
                                "source_url": u,
                                "text": truncate_social_text(para),
                                "date": None,
                            }
                        )
                        if len(snippets) >= 12:
                            break
                if len(snippets) >= 12:
                    break
            out["snippets"] = snippets[:12]
            out["available"] = bool(snippets)
        except Exception as e:
            logger.warning("web_scraper.failed", extra={"error": str(e)})
        return out
