"""
Web Scraper - Robust web page fetching with special handling

Features:
- PDF documents (text extraction)
- LinkedIn/Twitter profiles (via Jina.ai reader)
- HTML pages (clean text extraction)

Ported from PeopleFinderAI with improvements.
"""

import logging
import re
from typing import Optional

import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

# Constants
MAX_CONTENT_CHARS = 20000  # ~2k tokens
REQUEST_TIMEOUT = 30.0
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"

# Domains requiring Jina.ai proxy
JINA_DOMAINS = ["twitter.com", "x.com", "linkedin.com", "facebook.com"]


class WebScraper:
    """
    Web scraper with intelligent content extraction.

    Handles:
    - Regular HTML pages
    - PDF documents
    - Protected sites via Jina.ai (LinkedIn, Twitter)
    """

    def __init__(self, timeout: float = REQUEST_TIMEOUT):
        self.timeout = timeout
        self.headers = {
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.5",
        }

    async def fetch_page(self, url: str) -> str:
        """
        Fetch and extract text content from a URL.

        Args:
            url: The URL to fetch

        Returns:
            Extracted text content (max MAX_CONTENT_CHARS)
        """
        try:
            # Check if we need Jina.ai proxy
            if self._needs_jina(url):
                return await self._fetch_via_jina(url)

            async with httpx.AsyncClient(
                timeout=self.timeout, follow_redirects=True
            ) as client:
                response = await client.get(url, headers=self.headers)
                response.raise_for_status()

                content_type = response.headers.get("content-type", "").lower()

                # Handle PDF
                if "application/pdf" in content_type or url.lower().endswith(".pdf"):
                    return await self._extract_pdf(response.content)

                # Handle HTML
                return self._extract_html(response.text)

        except httpx.HTTPStatusError as e:
            logger.warning(f"HTTP {e.response.status_code} for {url}")
            # Try Jina as fallback for social sites
            if self._is_social_site(url):
                try:
                    return await self._fetch_via_jina(url)
                except Exception:
                    pass
            return f"Error: HTTP {e.response.status_code}"

        except httpx.TimeoutException:
            logger.warning(f"Timeout fetching {url}")
            return "Error: Request timed out"

        except Exception as e:
            logger.error(f"Error fetching {url}: {e}")
            return f"Error: {str(e)}"

    def _needs_jina(self, url: str) -> bool:
        """Check if URL needs Jina.ai proxy"""
        return any(domain in url.lower() for domain in JINA_DOMAINS)

    def _is_social_site(self, url: str) -> bool:
        """Check if URL is a social media site"""
        social = [
            "linkedin.com",
            "twitter.com",
            "x.com",
            "facebook.com",
            "instagram.com",
        ]
        return any(domain in url.lower() for domain in social)

    async def _fetch_via_jina(self, url: str) -> str:
        """Fetch via Jina.ai reader API for protected sites"""
        clean_url = re.sub(r"^https?://", "", url)
        jina_url = f"https://r.jina.ai/{clean_url}"

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.get(
                    jina_url, headers={"User-Agent": USER_AGENT}
                )

                if response.status_code == 200:
                    return response.text[:MAX_CONTENT_CHARS]
                else:
                    logger.warning(f"Jina returned {response.status_code} for {url}")
                    return f"Error: Could not fetch protected page (status {response.status_code})"

        except Exception as e:
            logger.error(f"Jina fetch failed for {url}: {e}")
            return f"Error: Jina.ai failed - {str(e)}"

    async def _extract_pdf(self, content: bytes) -> str:
        """Extract text from PDF content"""
        try:
            from io import BytesIO

            from pypdf import PdfReader

            reader = PdfReader(BytesIO(content))
            text_parts = []

            for page in reader.pages:
                page_text = page.extract_text()
                if page_text:
                    text_parts.append(page_text)

            full_text = "\n".join(text_parts)
            full_text = re.sub(r"\s+", " ", full_text).strip()
            return full_text[:MAX_CONTENT_CHARS]

        except ImportError:
            logger.error("pypdf not installed")
            return "Error: PDF extraction not available"

        except Exception as e:
            logger.error(f"PDF extraction failed: {e}")
            return f"Error: PDF extraction failed - {str(e)}"

    def _extract_html(self, html: str) -> str:
        """Extract clean text from HTML"""
        try:
            soup = BeautifulSoup(html, "html.parser")

            # Remove unwanted elements
            for tag in soup(
                ["script", "style", "nav", "footer", "header", "aside", "noscript"]
            ):
                tag.decompose()

            # Remove hidden elements
            for el in soup.find_all(style=re.compile(r"display:\s*none", re.I)):
                el.decompose()

            # Get text
            text = soup.get_text(separator=" ", strip=True)
            text = re.sub(r"\s+", " ", text)
            return text[:MAX_CONTENT_CHARS]

        except Exception as e:
            logger.error(f"HTML extraction failed: {e}")
            return self._basic_html_extraction(html)

    def _basic_html_extraction(self, html: str) -> str:
        """Fallback HTML extraction using regex"""
        text = re.sub(r"<script[^>]*>[\s\S]*?</script>", "", html, flags=re.IGNORECASE)
        text = re.sub(r"<style[^>]*>[\s\S]*?</style>", "", text, flags=re.IGNORECASE)
        text = re.sub(r"<[^>]+>", " ", text)
        text = re.sub(r"&nbsp;", " ", text)
        text = re.sub(r"&amp;", "&", text)
        text = re.sub(r"\s+", " ", text).strip()
        return text[:MAX_CONTENT_CHARS]


# Singleton
_scraper: Optional[WebScraper] = None


def get_scraper() -> WebScraper:
    """Get singleton WebScraper"""
    global _scraper
    if _scraper is None:
        _scraper = WebScraper()
    return _scraper


async def fetch_page(url: str) -> str:
    """
    Convenience function to fetch a page.

    Usage:
        content = await fetch_page("https://example.com")
    """
    return await get_scraper().fetch_page(url)
