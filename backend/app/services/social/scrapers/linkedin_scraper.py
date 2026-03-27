"""
LinkedIn: use known URL or site:linkedin.com/in search + view_page.
Never raises — returns partial LinkedInData dict.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from app.features.intelligence.search import fetch_page, search

from ..text_utils import truncate_social_text

logger = logging.getLogger(__name__)


class LinkedInScraper:
    async def scrape(
        self,
        *,
        name: str,
        location: Optional[str],
        company: Optional[str],
        linkedin_url: Optional[str],
    ) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "available": False,
            "headline": "",
            "current_role": "",
            "company": company or "",
            "past_roles": [],
            "skills": [],
            "about": "",
            "recent_posts": [],
            "connection_tier": "",
            "profile_url": linkedin_url or "",
        }
        try:
            target_url = (linkedin_url or "").strip()
            if not target_url:
                loc = location or company or ""
                q = f'"{name}" {loc} site:linkedin.com/in'
                results = await search(q, max_results=5)
                for r in results:
                    if "linkedin.com/in/" in (r.url or ""):
                        target_url = r.url
                        break
            if not target_url:
                return out

            out["profile_url"] = target_url
            content = await fetch_page(target_url)
            if not content or len(content) < 50:
                out["available"] = bool(linkedin_url)
                return out

            out["available"] = True
            # Heuristic extraction from page text (LinkedIn often auth-walls)
            lines = [ln.strip() for ln in content.splitlines() if ln.strip()]
            if lines:
                out["headline"] = truncate_social_text(lines[0])
            about_m = re.search(r"(?is)About\s*(.+?)(?:Experience|Education|Skills)", content)
            if about_m:
                out["about"] = truncate_social_text(about_m.group(1)[:2000])
            skills = re.findall(r"skill[s]?\s*[:\-]\s*([^\n]{3,80})", content, re.I)
            out["skills"] = [truncate_social_text(s) for s in skills[:15]]
            posts = re.findall(r"(?i)(?:post|activity)[^\n]{0,40}:\s*([^\n]{20,500})", content)
            out["recent_posts"] = [truncate_social_text(p) for p in posts[:20]]
            conn = re.search(r"(\d+\+?)\s*connections?", content, re.I)
            if conn:
                out["connection_tier"] = conn.group(1)
        except Exception as e:
            logger.warning("linkedin_scraper.failed", extra={"error": str(e)})
        return out

    @staticmethod
    def from_dict(d: Dict[str, Any]) -> Dict[str, Any]:
        return d
