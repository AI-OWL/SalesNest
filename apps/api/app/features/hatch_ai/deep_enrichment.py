"""
Multi-agent Company Information enrichment pipeline.

Specialized agents run in parallel, each scraping different sources (or pulling CRM)
with focused extraction prompts. A MergeAgent combines all outputs into
the final company_dna and hatch_config write.

Agents:
  WebAgent         — company website pages
  ReviewAgent      — G2, Capterra, Trustpilot reviews
  SocialAgent      — Reddit mentions and discussions
  SearchAgent      — LinkedIn, news, job postings
  CompetitorAgent  — competitor positioning and weaknesses
  CRMAgent         — HubSpot / Salesforce deal history (when connected)

Status stored on Organization.settings["dna_deep_enrichment"].
Admin CRM job status: Organization.settings["crm_enrichment"].
"""

from __future__ import annotations

import asyncio
import logging
import re
import time
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.features.crm.deal_enrichment import DealRecord, pull_deals_for_org
from app.features.hatch_ai.llm import openai_chat_json
from app.features.intelligence.search.providers import get_search_service
from app.features.intelligence.search.scraper import get_scraper
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig
from app.models.organizations import Organization

logger = logging.getLogger(__name__)

SETTINGS_KEY = "dna_deep_enrichment"
CRM_ENRICHMENT_ORG_KEY = "crm_enrichment"
_DEEP_ENRICH_BODY_TIMEOUT_SEC = 1200.0
_CRM_MAX_DEALS_IN_PROMPT = 200
_DEFAULT_DEEP_CRM_TIMELINE_DAYS = 90


# ---------------------------------------------------------------------------
# Status helpers
# ---------------------------------------------------------------------------


def get_dna_enrichment_status(organization_id: UUID) -> Dict[str, Any]:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            return {"status": "not_started", "updated_at": None, "error": None}
        raw = (org.settings or {}).get(SETTINGS_KEY)
        if not raw or not isinstance(raw, dict):
            return {"status": "not_started", "updated_at": None, "error": None}
        return {
            "status": raw.get("status") or "not_started",
            "updated_at": raw.get("updated_at"),
            "error": raw.get("error"),
        }


def _merge_org_settings(organization_id: UUID, patch: Dict[str, Any]) -> None:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            return
        s = dict(org.settings or {})
        current = dict(s.get(SETTINGS_KEY) or {})
        s[SETTINGS_KEY] = {**current, **patch}
        org.settings = s
        db.add(org)


def _set_dna_enrichment_status(
    organization_id: UUID,
    status: str,
    error: Optional[str] = None,
) -> None:
    ts = datetime.now(timezone.utc).isoformat()
    try:
        _merge_org_settings(
            organization_id,
            {"status": status, "updated_at": ts, "error": error},
        )
    except Exception:
        logger.exception(
            "Failed to write dna_enrichment status=%s for org %s",
            status,
            organization_id,
        )


def mark_dna_enrichment_pending(organization_id: UUID) -> None:
    _set_dna_enrichment_status(organization_id, "pending", None)


def report_dna_enrichment_failure(organization_id: UUID, message: str) -> None:
    _set_dna_enrichment_status(organization_id, "failed", (message or "unknown")[:2000])


# ---------------------------------------------------------------------------
# Data structures
# ---------------------------------------------------------------------------


@dataclass
class OnboardingContext:
    company_name: str
    industry: str
    what_selling: str
    who_you_sell_to: str = ""


@dataclass
class AgentResult:
    agent: str
    success: bool
    duration_ms: int
    fields: Dict[str, Any] = field(default_factory=dict)
    confidence: Dict[str, str] = field(default_factory=dict)
    raw_text_length: int = 0
    error: Optional[str] = None


# ---------------------------------------------------------------------------
# Shared utilities
# ---------------------------------------------------------------------------


def _normalize_base_url(website: Optional[str]) -> Optional[str]:
    if not website or not str(website).strip():
        return None
    w = str(website).strip()
    if not w.startswith(("http://", "https://")):
        w = f"https://{w}"
    try:
        p = urlparse(w)
        if not p.netloc:
            return None
        return f"{p.scheme}://{p.netloc}"
    except Exception:
        return None


def _is_error_page(text: str) -> bool:
    t = (text or "")[:200].lower()
    if text.startswith("Error:") or "could not be accessed" in t:
        return True
    return len((text or "").strip()) < 30


async def _fetch_pages(urls: List[str], max_chars_each: int = 15_000) -> str:
    """Fetch multiple pages concurrently, return combined text."""
    scraper = get_scraper()
    results: List[str] = []

    async def _fetch(url: str) -> Optional[str]:
        try:
            body = await asyncio.wait_for(scraper.fetch_page(url), timeout=30.0)
            if body and not _is_error_page(body):
                return body[:max_chars_each]
        except Exception as e:
            logger.debug("fetch %s: %s", url, e)
        return None

    fetched = await asyncio.gather(*[_fetch(u) for u in urls], return_exceptions=True)
    for url, result in zip(urls, fetched):
        if isinstance(result, str) and result:
            results.append(f"--- {url} ---\n{result}")
        elif isinstance(result, Exception):
            logger.debug("fetch error %s: %s", url, result)

    return "\n\n".join(results)


async def _search_and_collect(
    queries: List[str],
    max_results_each: int = 5,
    fetch_top_n_urls: int = 0,
    max_chars_each: int = 10_000,
) -> Tuple[str, List[str]]:
    """
    Run searches, return (snippets_text, list_of_urls_found).
    If fetch_top_n_urls > 0, also fetches those pages and appends to snippets.
    """
    svc = get_search_service()
    if not svc.available_providers:
        return "(No search API configured)", []

    snippet_blocks: List[str] = []
    all_urls: List[str] = []

    for query in queries:
        try:
            results = await svc.search(query, max_results=max_results_each)
            lines = [f"Query: {query}"]
            for r in results:
                lines.append(f"- {r.title} | {r.url}\n  {r.snippet or ''}")
                all_urls.append(r.url)
            snippet_blocks.append("\n".join(lines))
        except Exception as e:
            logger.warning("search failed %r: %s", query, e)

    snippets = "\n\n".join(snippet_blocks)[:25_000]

    if fetch_top_n_urls > 0 and all_urls:
        urls_to_fetch = all_urls[:fetch_top_n_urls]
        page_text = await _fetch_pages(urls_to_fetch, max_chars_each=max_chars_each)
        if page_text:
            snippets = snippets + "\n\n--- FETCHED PAGES ---\n" + page_text

    return snippets, all_urls


def _first_linkedin_company_url(text: str) -> Optional[str]:
    m = re.search(
        r"https?://([a-z]*\.)?linkedin\.com/company/[A-Za-z0-9._%-]+",
        text,
        re.I,
    )
    if m:
        u = m.group(0)
        return re.split(r'[\s)"\']', u)[0].rstrip(").,;].")
    return None


def _timer() -> callable:
    start = time.monotonic()
    return lambda: int((time.monotonic() - start) * 1000)


# ---------------------------------------------------------------------------
# AGENT 1: WebAgent
# ---------------------------------------------------------------------------


async def web_agent(website_url: Optional[str], company_name: str) -> AgentResult:
    t = _timer()
    agent_name = "WebAgent"

    if not website_url:
        return AgentResult(
            agent=agent_name,
            success=False,
            duration_ms=t(),
            error="No website URL provided",
        )

    base = _normalize_base_url(website_url)
    if not base:
        return AgentResult(
            agent=agent_name,
            success=False,
            duration_ms=t(),
            error="Could not normalize website URL",
        )

    try:
        paths = ["/", "/about", "/about-us", "/product", "/products", "/pricing"]
        urls = [base.rstrip("/") + p for p in paths]
        website_text = await _fetch_pages(urls, max_chars_each=15_000)

        if not website_text.strip():
            return AgentResult(
                agent=agent_name,
                success=False,
                duration_ms=t(),
                error="All website pages returned empty or errors",
            )

        system = (
            "You are analyzing a company website to build a B2B sales training profile. "
            "Extract structured information using language directly from the source. "
            "Be precise and grounded in what you actually read."
        )
        user_prompt = f"""Analyze this company website content for {company_name}.

{website_text[:70_000]}

Return JSON only (no markdown):
{{
  "company_description": "2-4 sentences: what the business does for customers",
  "company_one_pager": "what makes them different / why they win, 1-2 short paragraphs",
  "icp_description": "ideal customer profile, 2-5 sentences",
  "prospect_roles": ["3-8 specific buyer titles"],
  "prospect_company_size_range": "e.g. 50-500 employees or empty string",
  "core_value_proposition": "core value vs alternatives, 1-2 sentences",
  "product_description": "what the product/service is and outcome for buyers",
  "field_confidence": {{
    "company_description": "high|medium|low",
    "company_one_pager": "high|medium|low",
    "icp_description": "high|medium|low",
    "prospect_roles": "high|medium|low",
    "core_value_proposition": "high|medium|low",
    "product_description": "high|medium|low"
  }}
}}

Use empty strings or [] for missing fields. Never null."""

        extracted = await openai_chat_json(
            system,
            user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(website_text))
        return AgentResult(
            agent=agent_name,
            success=True,
            duration_ms=t(),
            fields=extracted,
            confidence=conf,
            raw_text_length=len(website_text),
        )

    except Exception as e:
        logger.warning("%s failed: %s", agent_name, e)
        return AgentResult(agent=agent_name, success=False, duration_ms=t(), error=str(e))


# ---------------------------------------------------------------------------
# AGENT 2: ReviewAgent
# ---------------------------------------------------------------------------


async def review_agent(company_name: str, website_url: Optional[str]) -> AgentResult:
    t = _timer()
    agent_name = "ReviewAgent"

    try:
        queries = [
            f'"{company_name}" reviews site:g2.com',
            f'"{company_name}" reviews site:capterra.com',
            f'"{company_name}" site:trustpilot.com reviews',
            f'"{company_name}" software reviews complaints',
            f'"{company_name}" customer feedback',
        ]

        review_text, urls = await _search_and_collect(
            queries,
            max_results_each=4,
            fetch_top_n_urls=4,
            max_chars_each=12_000,
        )

        if not review_text.strip() or len(review_text) < 100:
            return AgentResult(
                agent=agent_name,
                success=False,
                duration_ms=t(),
                error="No review content found",
            )

        system = (
            "You are analyzing software reviews written by real buyers. "
            "Your goal is to extract the EXACT language buyers use — especially objections, "
            "complaints, and concerns. Do not paraphrase buyer words. "
            "Preserve authentic buyer language. Focus on patterns across multiple reviews."
        )
        user_prompt = f"""Analyze these reviews and search results for {company_name}.

{review_text[:70_000]}

Return JSON only (no markdown):
{{
  "common_objections": [
    "3-8 exact objection phrases buyers use, e.g. 'We already have Gong' or 'Too expensive for our team size'"
  ],
  "pain_points": [
    "3-6 problems buyers had before buying or problems with the product"
  ],
  "buyer_praise": [
    "3-5 things buyers love most — use their words"
  ],
  "competitor_mentions": [
    "competitors buyers compared against, e.g. 'Gong', 'Chorus', 'Highspot'"
  ],
  "buyer_language": [
    "5-8 key phrases buyers naturally use when talking about this problem space"
  ],
  "field_confidence": {{
    "common_objections": "high|medium|low",
    "pain_points": "high|medium|low",
    "buyer_praise": "high|medium|low",
    "competitor_mentions": "high|medium|low",
    "buyer_language": "high|medium|low"
  }}
}}

If no reviews found, return empty lists. Never null."""

        extracted = await openai_chat_json(
            system,
            user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(review_text))
        return AgentResult(
            agent=agent_name,
            success=True,
            duration_ms=t(),
            fields=extracted,
            confidence=conf,
            raw_text_length=len(review_text),
        )

    except Exception as e:
        logger.warning("%s failed: %s", agent_name, e)
        return AgentResult(agent=agent_name, success=False, duration_ms=t(), error=str(e))


# ---------------------------------------------------------------------------
# AGENT 3: SocialAgent
# ---------------------------------------------------------------------------


async def social_agent(company_name: str, industry: str) -> AgentResult:
    t = _timer()
    agent_name = "SocialAgent"

    try:
        queries = [
            f'"{company_name}" reddit',
            f'"{company_name}" alternatives reddit',
            f'"{company_name}" vs reddit',
            f"{industry} sales training problems reddit",
            f'"{company_name}" honest review',
        ]

        social_text, urls = await _search_and_collect(
            queries,
            max_results_each=4,
            fetch_top_n_urls=3,
            max_chars_each=10_000,
        )

        if not social_text.strip() or len(social_text) < 100:
            return AgentResult(
                agent=agent_name,
                success=False,
                duration_ms=t(),
                error="No social content found",
            )

        system = (
            "You are analyzing social media discussions and forum posts. "
            "Extract candid, unfiltered opinions from real users. "
            "Focus on objections, comparisons to competitors, and recurring complaints or praise. "
            "Preserve authentic language — do not sanitize or paraphrase."
        )
        user_prompt = f"""Analyze these social discussions about {company_name} in the {industry} space.

{social_text[:60_000]}

Return JSON only (no markdown):
{{
  "social_objections": [
    "3-6 objections or concerns raised in social discussions"
  ],
  "competitor_comparisons": [
    "how users compare this to alternatives, e.g. 'Gong is better for call recording'"
  ],
  "community_sentiment": "positive|mixed|negative — one word plus a 1-sentence reason",
  "recurring_complaints": [
    "3-5 recurring complaints or frustrations mentioned multiple times"
  ],
  "field_confidence": {{
    "social_objections": "high|medium|low",
    "competitor_comparisons": "high|medium|low",
    "community_sentiment": "high|medium|low",
    "recurring_complaints": "high|medium|low"
  }}
}}

Return empty lists if nothing relevant found. Never null."""

        extracted = await openai_chat_json(
            system,
            user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(social_text))
        return AgentResult(
            agent=agent_name,
            success=True,
            duration_ms=t(),
            fields=extracted,
            confidence=conf,
            raw_text_length=len(social_text),
        )

    except Exception as e:
        logger.warning("%s failed: %s", agent_name, e)
        return AgentResult(agent=agent_name, success=False, duration_ms=t(), error=str(e))


# ---------------------------------------------------------------------------
# AGENT 4: SearchAgent
# ---------------------------------------------------------------------------


async def search_agent(
    company_name: str,
    industry: str,
    website_url: Optional[str],
) -> AgentResult:
    t = _timer()
    agent_name = "SearchAgent"

    try:
        queries = [
            f'"{company_name}" site:linkedin.com/company',
            f'"{company_name}" {industry} latest news 2024 OR 2025',
            f'"{company_name}" funding OR partnership OR product launch',
            f"{company_name} {industry} sales representative job posting",
        ]

        search_text, urls = await _search_and_collect(
            queries,
            max_results_each=5,
            fetch_top_n_urls=0,
        )

        # Try fetching LinkedIn company page via Jina
        linkedin_text = ""
        li_url = _first_linkedin_company_url(search_text)
        if li_url:
            try:
                raw = await asyncio.wait_for(get_scraper().fetch_page(li_url), timeout=45.0)
                if raw and not _is_error_page(raw):
                    linkedin_text = f"--- LINKEDIN ---\n{raw[:10_000]}"
            except Exception as e:
                logger.debug("LinkedIn fetch failed: %s", e)

        combined = (search_text + "\n\n" + linkedin_text).strip()

        if not combined or len(combined) < 100:
            return AgentResult(
                agent=agent_name,
                success=False,
                duration_ms=t(),
                error="No search content found",
            )

        system = (
            "You are analyzing news, LinkedIn, and job postings for a B2B company. "
            "Extract professional positioning, recent developments, and signals about "
            "what skills/roles they prioritize (which reveals training gaps)."
        )
        user_prompt = f"""Analyze this search intelligence for {company_name} in {industry}.

{combined[:60_000]}

Return JSON only (no markdown):
{{
  "recent_news": [
    "2-4 notable recent developments about the company"
  ],
  "linkedin_description": "company description from LinkedIn if found, else empty string",
  "hiring_signals": [
    "3-5 roles or skills they are actively hiring for — signals training priorities"
  ],
  "company_stage": "startup|growth|enterprise — best guess from signals",
  "sales_methodology": "inferred sales motion from LinkedIn + job posts, 1-3 sentences",
  "field_confidence": {{
    "recent_news": "high|medium|low",
    "linkedin_description": "high|medium|low",
    "hiring_signals": "high|medium|low",
    "company_stage": "high|medium|low",
    "sales_methodology": "high|medium|low"
  }}
}}

Return empty strings or [] for missing fields. Never null."""

        extracted = await openai_chat_json(
            system,
            user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(combined))
        return AgentResult(
            agent=agent_name,
            success=True,
            duration_ms=t(),
            fields=extracted,
            confidence=conf,
            raw_text_length=len(combined),
        )

    except Exception as e:
        logger.warning("%s failed: %s", agent_name, e)
        return AgentResult(agent=agent_name, success=False, duration_ms=t(), error=str(e))


# ---------------------------------------------------------------------------
# AGENT 5: CompetitorAgent
# ---------------------------------------------------------------------------


async def competitor_agent(
    company_name: str,
    industry: str,
    competitor_mentions: List[str],
) -> AgentResult:
    t = _timer()
    agent_name = "CompetitorAgent"

    try:
        queries = [
            f"{company_name} vs competitors {industry}",
            f"{company_name} alternatives comparison",
            f"{industry} top tools comparison",
        ]

        # Add specific competitor queries if we have names
        for comp in competitor_mentions[:3]:
            queries.append(f'"{company_name}" vs "{comp}"')

        comp_text, urls = await _search_and_collect(
            queries,
            max_results_each=4,
            fetch_top_n_urls=2,
            max_chars_each=8_000,
        )

        if not comp_text.strip() or len(comp_text) < 100:
            return AgentResult(
                agent=agent_name,
                success=False,
                duration_ms=t(),
                error="No competitor content found",
            )

        system = (
            "You are doing competitive intelligence analysis for sales training. "
            "Extract how competitors position, their weaknesses, and key differentiators. "
            "This will be used to build competitive battle card training modules for sales reps."
        )
        user_prompt = f"""Analyze competitive landscape for {company_name} in {industry}.
Known competitors from reviews: {', '.join(competitor_mentions) or 'unknown'}

{comp_text[:60_000]}

Return JSON only (no markdown):
{{
  "competitors": [
    "3-6 main competitor names"
  ],
  "competitive_positioning": "how {company_name} differs from competitors, 2-3 sentences",
  "competitor_weaknesses": [
    "3-5 weaknesses buyers mention about competitor products — what {company_name} can exploit"
  ],
  "battle_card_points": [
    "4-6 key differentiators reps should use when competing, as short punchy bullet points"
  ],
  "field_confidence": {{
    "competitors": "high|medium|low",
    "competitive_positioning": "high|medium|low",
    "competitor_weaknesses": "high|medium|low",
    "battle_card_points": "high|medium|low"
  }}
}}

Return empty lists or strings if not enough data. Never null."""

        extracted = await openai_chat_json(
            system,
            user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(comp_text))
        return AgentResult(
            agent=agent_name,
            success=True,
            duration_ms=t(),
            fields=extracted,
            confidence=conf,
            raw_text_length=len(comp_text),
        )

    except Exception as e:
        logger.warning("%s failed: %s", agent_name, e)
        return AgentResult(agent=agent_name, success=False, duration_ms=t(), error=str(e))


# ---------------------------------------------------------------------------
# AGENT 6: CRMAgent
# ---------------------------------------------------------------------------


def _compute_crm_deal_stats(deals: List[DealRecord]) -> Dict[str, Any]:
    won = [d for d in deals if d.outcome == "won"]
    lost = [d for d in deals if d.outcome == "lost"]
    open_d = [d for d in deals if d.outcome == "open"]
    closed_n = len(won) + len(lost)
    if closed_n > 0:
        win_rate = round(100.0 * len(won) / closed_n, 2)
    else:
        win_rate = 0.0
    won_amounts = [d.amount for d in won if d.amount is not None]
    avg_deal = round(sum(won_amounts) / len(won_amounts), 2) if won_amounts else 0.0
    won_days = [d.days_in_pipeline for d in won if d.days_in_pipeline is not None]
    avg_cycle = int(round(sum(won_days) / len(won_days))) if won_days else 0
    stage_counts = Counter((d.stage or "").strip() for d in lost if (d.stage or "").strip())
    top_lost_stages = [s for s, _ in stage_counts.most_common(8)]
    return {
        "deals_analyzed": len(deals),
        "lost_deals_count": len(lost),
        "won_deals_count": len(won),
        "open_deals_count": len(open_d),
        "win_rate": win_rate,
        "avg_deal_size": avg_deal,
        "avg_sales_cycle_days": avg_cycle,
        "top_lost_stages": top_lost_stages,
    }


def _build_crm_deal_blocks(deals: List[DealRecord]) -> str:
    """Prioritize lost, then open, then won; cap at _CRM_MAX_DEALS_IN_PROMPT."""
    lost = [d for d in deals if d.outcome == "lost"]
    open_d = [d for d in deals if d.outcome == "open"]
    won = [d for d in deals if d.outcome == "won"]
    ordered: List[DealRecord] = (lost + open_d + won)[:_CRM_MAX_DEALS_IN_PROMPT]
    blocks: List[str] = []
    for d in ordered:
        notes_txt = "\n".join(f"  - {n}" for n in (d.notes or [])[:20])
        if d.outcome == "lost":
            blocks.append(
                f"LOST DEAL\n"
                f"  id: {d.deal_id}\n  name: {d.name}\n  stage: {d.stage}\n"
                f"  lost_reason: {d.lost_reason or ''}\n"
                f"  contact_title: {d.contact_title or ''}\n"
                f"  notes:\n{notes_txt or '  (none)'}"
            )
        elif d.outcome == "won":
            blocks.append(
                f"WON DEAL\n"
                f"  id: {d.deal_id}\n  name: {d.name}\n  stage: {d.stage}\n"
                f"  amount: {d.amount}\n  days_in_pipeline: {d.days_in_pipeline}\n"
                f"  notes:\n{notes_txt or '  (none)'}"
            )
        else:
            blocks.append(
                f"OPEN DEAL\n"
                f"  id: {d.deal_id}\n  name: {d.name}\n  stage: {d.stage}\n"
                f"  contact_title: {d.contact_title or ''}\n"
                f"  notes:\n{notes_txt or '  (none)'}"
            )
    return "\n\n---\n\n".join(blocks)


def _verbatim_lost_reasons(lost: List[DealRecord]) -> List[str]:
    out: List[str] = []
    for d in lost:
        lr = (d.lost_reason or "").strip()
        if lr:
            out.append(lr)
    return list(dict.fromkeys(out))


async def crm_agent(
    organization_id: UUID,
    timeline_days: int = _DEFAULT_DEEP_CRM_TIMELINE_DAYS,
) -> AgentResult:
    t = _timer()
    agent_name = "CRMAgent"

    try:
        deals = await pull_deals_for_org(organization_id, timeline_days=timeline_days)
        if not deals:
            return AgentResult(
                agent=agent_name,
                success=False,
                duration_ms=t(),
                error="No CRM connected or no deals found",
            )

        won = [d for d in deals if d.outcome == "won"]
        lost = [d for d in deals if d.outcome == "lost"]
        _open = [d for d in deals if d.outcome == "open"]
        provider = (deals[0].source or "unknown").strip() or "unknown"
        stats = _compute_crm_deal_stats(deals)
        analysis = _build_crm_deal_blocks(deals)
        verbatim_obj = _verbatim_lost_reasons(lost)

        system = (
            "You are analyzing REAL CRM deal data — actual closed and open deals from "
            "this company's pipeline. This is the highest quality signal available. "
            "Extract exact phrases from lost_reason fields verbatim as objections. "
            "Identify patterns that appear across multiple deals. "
            "Return valid JSON only (no markdown)."
        )
        user_prompt = f"""CRM provider: {provider}. Timeline: last {timeline_days} days.
Deals: {len(lost)} lost, {len(won)} won, {len(_open)} open (total {len(deals)} in prompt).

{analysis[:120_000]}

Return JSON only (no markdown):
{{
  "crm_objections": [
    "Objection strings — prefer exact verbatim phrases from lost_reason fields in the data"
  ],
  "crm_buyer_language": [
    "Short phrases or quotes distilled from deal notes (buyer/pipeline language)"
  ],
  "top_lost_stages": [
    "Stage names that correlate with losses (refine the list; may overlap pipeline stages shown)"
  ],
  "competitor_mentions": [
    "Named competitors or 'vs X' from notes and lost reasons"
  ],
  "field_confidence": {{
    "crm_objections": "high",
    "crm_buyer_language": "high",
    "top_lost_stages": "high",
    "competitor_mentions": "high"
  }}
}}

Use empty lists if nothing applies. Never null — use []."""

        extracted = await openai_chat_json(
            system,
            user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.1,
            timeout=120.0,
        )
        extracted.pop("field_confidence", None)

        crm_obj = _coerce_list(extracted.get("crm_objections", []), max_items=40, max_chars=800)
        crm_obj = list(dict.fromkeys([*verbatim_obj, *crm_obj]))[:40]
        crm_lang = _coerce_list(extracted.get("crm_buyer_language", []), max_items=20)
        comp_mentions = _coerce_list(extracted.get("competitor_mentions", []), max_items=20)
        top_stages = _coerce_list(extracted.get("top_lost_stages", []), max_items=8)
        if not top_stages and stats.get("top_lost_stages"):
            top_stages = list(stats["top_lost_stages"])[:8]

        fields: Dict[str, Any] = {
            "crm_objections": crm_obj,
            "crm_buyer_language": crm_lang,
            "top_lost_stages": top_stages,
            "competitor_mentions": comp_mentions,
            "win_rate": float(stats["win_rate"]),
            "avg_deal_size": float(stats["avg_deal_size"]),
            "avg_sales_cycle_days": int(stats["avg_sales_cycle_days"]),
            "deals_analyzed": int(stats["deals_analyzed"]),
            "lost_deals_count": int(stats["lost_deals_count"]),
            "won_deals_count": int(stats["won_deals_count"]),
            "crm_provider": provider,
        }
        conf: Dict[str, str] = {name: "high" for name in list(fields)}

        logger.info(
            "%s complete: %dms, deals=%d",
            agent_name,
            t(),
            len(deals),
        )
        return AgentResult(
            agent=agent_name,
            success=True,
            duration_ms=t(),
            fields=fields,
            confidence=conf,
            raw_text_length=len(analysis),
        )

    except Exception as e:
        logger.warning("%s failed: %s", agent_name, e)
        return AgentResult(agent=agent_name, success=False, duration_ms=t(), error=str(e))


# ---------------------------------------------------------------------------
# MERGE AGENT
# ---------------------------------------------------------------------------


def _coerce_list(val: Any, max_items: int = 12, max_chars: int = 500) -> List[str]:
    if not isinstance(val, list):
        return []
    return [str(x)[:max_chars] for x in val if str(x).strip()][:max_items]


def _coerce_str(val: Any) -> str:
    if not val:
        return ""
    return str(val).strip()


def _resolve_confidence(
    field: str,
    agent_results: List[AgentResult],
    primary_agent: Optional[str] = None,
) -> str:
    """
    high  = found by ReviewAgent OR found by 2+ agents
    medium = found by exactly 1 agent (not ReviewAgent)
    low   = not found by any agent (ctx fallback used)
    """
    agents_with_field = [
        r for r in agent_results if r.success and r.fields.get(field) and r.confidence.get(field)
    ]
    if not agents_with_field:
        return "low"
    if any(r.agent == "ReviewAgent" for r in agents_with_field):
        return "high"
    if len(agents_with_field) >= 2:
        return "high"
    conf = agents_with_field[0].confidence.get(field, "medium")
    return conf if conf in ("high", "medium", "low") else "medium"


def merge_agent(
    results: List[AgentResult],
    ctx: OnboardingContext,
) -> Dict[str, Any]:
    """
    Merge all agent outputs into final DNA fields.
    Each field uses the best available source with confidence-weighted selection.
    """
    web = next((r for r in results if r.agent == "WebAgent" and r.success), None)
    review = next((r for r in results if r.agent == "ReviewAgent" and r.success), None)
    social = next((r for r in results if r.agent == "SocialAgent" and r.success), None)
    search = next((r for r in results if r.agent == "SearchAgent" and r.success), None)
    competitor = next((r for r in results if r.agent == "CompetitorAgent" and r.success), None)
    crm = next((r for r in results if r.agent == "CRMAgent" and r.success), None)

    def _get(*sources_and_keys: Tuple[Optional[AgentResult], str]) -> str:
        for src, key in sources_and_keys:
            if src and src.fields.get(key):
                return _coerce_str(src.fields[key])
        return ""

    # --- Core DNA fields ---
    company_description = (
        _get(
            (web, "company_description"),
            (search, "linkedin_description"),
        )
        or f"{ctx.company_name} offers {ctx.what_selling or ctx.industry + ' solutions'} for B2B teams."
    )

    company_one_pager = (
        _get(
            (web, "company_one_pager"),
        )
        or ""
    )

    icp_description = _get(
        (web, "icp_description"),
    ) or (
        f"B2B companies in {ctx.industry} looking for {ctx.what_selling}." if ctx.industry else ""
    )

    prospect_roles_raw = []
    if web and web.fields.get("prospect_roles"):
        prospect_roles_raw.extend(_coerce_list(web.fields["prospect_roles"]))
    if search and search.fields.get("hiring_signals"):
        prospect_roles_raw.extend(_coerce_list(search.fields["hiring_signals"]))
    prospect_roles = list(dict.fromkeys(prospect_roles_raw))[:8]
    if not prospect_roles:
        prospect_roles = [f"{ctx.industry} Decision Maker" if ctx.industry else "Economic Buyer"]

    sales_methodology = (
        _get(
            (search, "sales_methodology"),
            (web, "company_one_pager"),
        )
        or ""
    )

    product_description = (
        _get(
            (web, "product_description"),
        )
        or ctx.what_selling
        or ""
    )

    core_value_proposition = (
        _get(
            (web, "core_value_proposition"),
        )
        or ""
    )

    # --- Objections: CRM first (highest signal), then Review, then Social ---
    all_objections: List[str] = []
    if crm and crm.fields.get("crm_objections"):
        all_objections.extend(_coerce_list(crm.fields["crm_objections"], max_items=20))
    if review and review.fields.get("common_objections"):
        all_objections.extend(_coerce_list(review.fields["common_objections"], max_items=8))
    if social and social.fields.get("social_objections"):
        all_objections.extend(_coerce_list(social.fields["social_objections"], max_items=4))
    all_objections = list(dict.fromkeys(all_objections))[:20]
    if not all_objections:
        all_objections = [
            "We already have a solution in place",
            "Budget is tight this quarter",
            "Need to loop in other stakeholders",
        ]

    # --- Buying scenarios: infer from review pain points ---
    buying_scenarios: List[str] = []
    if review and review.fields.get("pain_points"):
        buying_scenarios = _coerce_list(review.fields["pain_points"], max_items=6)
    if not buying_scenarios:
        buying_scenarios = [
            "First discovery call",
            "Follow-up after demo",
            "Competitive replacement conversation",
        ]

    # --- Competitor mentions: CRM first, then review + competitor agents ---
    competitor_mentions: List[str] = []
    if crm and crm.fields.get("competitor_mentions"):
        competitor_mentions.extend(_coerce_list(crm.fields["competitor_mentions"]))
    if review and review.fields.get("competitor_mentions"):
        competitor_mentions.extend(_coerce_list(review.fields["competitor_mentions"]))
    if competitor and competitor.fields.get("competitors"):
        competitor_mentions.extend(_coerce_list(competitor.fields["competitors"]))
    competitor_mentions = list(dict.fromkeys(competitor_mentions))[:8]

    # --- Build field_confidence ---
    field_confidence = {
        "company_description": _resolve_confidence("company_description", results),
        "company_one_pager": _resolve_confidence("company_one_pager", results),
        "icp_description": _resolve_confidence("icp_description", results),
        "prospect_roles": _resolve_confidence("prospect_roles", results),
        "sales_methodology": _resolve_confidence("sales_methodology", results),
        "product_description": _resolve_confidence("product_description", results),
        "core_value_proposition": _resolve_confidence("core_value_proposition", results),
        "common_objections": (
            "high" if ((crm and crm.success) or (review and review.success)) else "low"
        ),
        "common_buying_scenarios": "medium" if (review and review.success) else "low",
    }

    # --- Build ai_insights (everything stored for DNA review page) ---
    ai_insights: Dict[str, Any] = {
        "field_confidence": field_confidence,
        "sources": {
            "web_agent": web.success if web else False,
            "review_agent": review.success if review else False,
            "social_agent": social.success if social else False,
            "search_agent": search.success if search else False,
            "competitor_agent": competitor.success if competitor else False,
            "crm_agent": crm.success if crm else False,
        },
        "agent_durations_ms": {r.agent: r.duration_ms for r in results},
        "agent_chars_processed": {r.agent: r.raw_text_length for r in results},
    }

    # Store rich additional data from agents
    if review and review.success:
        ai_insights["buyer_language"] = _coerce_list(review.fields.get("buyer_language", []))
        ai_insights["buyer_praise"] = _coerce_list(review.fields.get("buyer_praise", []))
        ai_insights["pain_points"] = _coerce_list(review.fields.get("pain_points", []))
    if social and social.success:
        ai_insights["community_sentiment"] = _coerce_str(social.fields.get("community_sentiment"))
        ai_insights["recurring_complaints"] = _coerce_list(
            social.fields.get("recurring_complaints", [])
        )
        ai_insights["competitor_comparisons"] = _coerce_list(
            social.fields.get("competitor_comparisons", [])
        )
    if competitor and competitor.success:
        ai_insights["battle_card_points"] = _coerce_list(
            competitor.fields.get("battle_card_points", [])
        )
        ai_insights["competitor_weaknesses"] = _coerce_list(
            competitor.fields.get("competitor_weaknesses", [])
        )
        ai_insights["competitive_positioning"] = _coerce_str(
            competitor.fields.get("competitive_positioning")
        )
    if search and search.success:
        ai_insights["recent_news"] = _coerce_list(search.fields.get("recent_news", []))
        ai_insights["hiring_signals"] = _coerce_list(search.fields.get("hiring_signals", []))
        ai_insights["company_stage"] = _coerce_str(search.fields.get("company_stage"))
    if crm and crm.success and crm.fields:
        cfe = dict(crm.fields)
        prov = cfe.pop("crm_provider", "unknown")
        ai_insights["crm_enrichment"] = {
            **cfe,
            "timeline_days": _DEFAULT_DEEP_CRM_TIMELINE_DAYS,
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
            "provider": (str(prov).strip() or "unknown"),
        }
        if cfe.get("crm_buyer_language"):
            ai_insights["crm_buyer_language"] = _coerce_list(
                cfe.get("crm_buyer_language", []), max_items=25
            )
    if competitor_mentions:
        ai_insights["competitor_mentions"] = competitor_mentions

    return {
        "company_description": company_description,
        "company_one_pager": company_one_pager,
        "icp_description": icp_description,
        "prospect_roles": prospect_roles,
        "sales_methodology": sales_methodology,
        "product_description": product_description,
        "core_value_proposition": core_value_proposition,
        "common_objections": all_objections,
        "common_buying_scenarios": buying_scenarios,
        "competitor_mentions": competitor_mentions,
        "field_confidence": field_confidence,
        "ai_insights": ai_insights,
    }


# ---------------------------------------------------------------------------
# CRM enrichment persistence (admin on-demand + shared field merge)
# ---------------------------------------------------------------------------


def merge_crm_enrichment_org_settings(organization_id: UUID, patch: Dict[str, Any]) -> None:
    """Patch Organization.settings[crm_enrichment] (JSON-serializable values only)."""
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            return
        s = dict(org.settings or {})
        current = dict(s.get(CRM_ENRICHMENT_ORG_KEY) or {})
        s[CRM_ENRICHMENT_ORG_KEY] = {**current, **patch}
        org.settings = s
        db.add(org)


def apply_crm_enrichment_to_org(
    organization_id: UUID,
    crm_fields: Dict[str, Any],
    timeline_days: int,
) -> None:
    """
    Merge completed CRMAgent output into company_dna.ai_insights and hatch_config.
    `crm_fields` is a plain dict (e.g. from AgentResult.fields), no ORM objects.
    """
    from app.features.company_dna.crm_intelligence import apply_crm_fields_to_company_dna

    prov = (crm_fields.get("crm_provider") or "unknown").strip() or "unknown"
    snapshot = dict(crm_fields)
    crm_enrichment_payload = {
        **{k: v for k, v in snapshot.items() if k != "crm_provider"},
        "timeline_days": timeline_days,
        "analyzed_at": datetime.now(timezone.utc).isoformat(),
        "provider": prov,
    }

    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if not dna:
            cname = "Company"
            dna = CompanyDna(organization_id=organization_id, company_name=cname)
            db.add(dna)
            db.flush()

        prev = dict(dna.ai_insights or {}) if isinstance(dna.ai_insights, dict) else {}
        prev["crm_enrichment"] = crm_enrichment_payload
        if snapshot.get("crm_buyer_language"):
            prev["crm_buyer_language"] = _coerce_list(
                snapshot.get("crm_buyer_language", []), max_items=30
            )
        fc = (
            dict(prev.get("field_confidence") or {})
            if isinstance(prev.get("field_confidence"), dict)
            else {}
        )
        fc["common_objections"] = "high"
        prev["field_confidence"] = fc
        dna.ai_insights = prev

        cfg = db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        if not cfg:
            cfg = HatchConfig(organization_id=organization_id)
            db.add(cfg)

        apply_crm_fields_to_company_dna(dna, cfg, snapshot)
        db.flush()

    try:
        from app.features.hatch_admin.service import HatchAdminService

        HatchAdminService().compute_checklist_progress(organization_id)
    except Exception as e:
        logger.warning("checklist recompute after CRM enrich: %s", e)


def get_crm_enrichment_status_for_admin(organization_id: UUID) -> Dict[str, Any]:
    """
    Return JSON-ready status for GET /crm-enrichment/status.
    """
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org or not (org.settings or {}).get(CRM_ENRICHMENT_ORG_KEY):
            return {
                "status": "not_started",
                "timeline_days": 0,
                "deals_analyzed": 0,
                "objections_found": 0,
                "win_rate": 0.0,
                "updated_at": "",
                "error": None,
            }
        raw = (org.settings or {}).get(CRM_ENRICHMENT_ORG_KEY)
        if not isinstance(raw, dict):
            return {
                "status": "not_started",
                "timeline_days": 0,
                "deals_analyzed": 0,
                "objections_found": 0,
                "win_rate": 0.0,
                "updated_at": "",
                "error": None,
            }
        st = (raw.get("status") or "not_started") or "not_started"
        err = raw.get("error")
        return {
            "status": st,
            "timeline_days": int(raw.get("timeline_days") or 0),
            "deals_analyzed": int(raw.get("deals_analyzed") or 0),
            "objections_found": int(raw.get("objections_found") or 0),
            "win_rate": float(raw.get("win_rate") or 0.0),
            "updated_at": (raw.get("updated_at") or raw.get("started_at") or "") or "",
            "error": (str(err) if err is not None else None),
        }


async def run_admin_crm_enrichment_job(organization_id: UUID, timeline_days: int) -> None:
    """
    Background job for POST /crm-enrichment/start. Uses only primitives; DB via helpers.
    """
    ts = datetime.now(timezone.utc).isoformat()
    try:
        res = await crm_agent(organization_id, timeline_days=timeline_days)
        if not res.success or not res.fields:
            merge_crm_enrichment_org_settings(
                organization_id,
                {
                    "status": "failed",
                    "timeline_days": timeline_days,
                    "updated_at": ts,
                    "error": (res.error or "No CRM data extracted")[:2000],
                },
            )
            return
        apply_crm_enrichment_to_org(organization_id, res.fields, timeline_days)
        f = res.fields
        merge_crm_enrichment_org_settings(
            organization_id,
            {
                "status": "complete",
                "timeline_days": timeline_days,
                "deals_analyzed": int(f.get("deals_analyzed", 0)),
                "objections_found": len(f.get("crm_objections") or []),
                "win_rate": float(f.get("win_rate", 0.0)),
                "updated_at": ts,
                "error": None,
            },
        )
    except Exception as e:
        logger.exception("admin CRM enrichment job failed org=%s", organization_id)
        merge_crm_enrichment_org_settings(
            organization_id,
            {
                "status": "failed",
                "timeline_days": timeline_days,
                "updated_at": datetime.now(timezone.utc).isoformat(),
                "error": str(e)[:2000],
            },
        )


# ---------------------------------------------------------------------------
# ORCHESTRATOR
# ---------------------------------------------------------------------------


async def deep_enrich_company(
    organization_id: UUID,
    website_url: Optional[str],
    ctx: OnboardingContext,
) -> None:
    try:
        logger.info("deep_enrich_company start org=%s website=%s", organization_id, website_url)
        _set_dna_enrichment_status(organization_id, "pending", None)

        if not settings.OPENAI_API_KEY:
            _set_dna_enrichment_status(organization_id, "failed", "OPENAI_API_KEY not configured")
            return

        await asyncio.wait_for(
            _run_pipeline(organization_id, website_url, ctx),
            timeout=_DEEP_ENRICH_BODY_TIMEOUT_SEC,
        )
    except asyncio.TimeoutError:
        msg = f"Enrichment pipeline exceeded {_DEEP_ENRICH_BODY_TIMEOUT_SEC:.0f}s timeout."
        logger.error("deep_enrich timeout org=%s", organization_id)
        _set_dna_enrichment_status(organization_id, "failed", msg)
    except Exception as e:
        logger.exception("deep_enrich unexpected failure org=%s", organization_id)
        _set_dna_enrichment_status(organization_id, "failed", str(e)[:2000])


async def _run_pipeline(
    organization_id: UUID,
    website_url: Optional[str],
    ctx: OnboardingContext,
) -> None:
    pipeline_start = time.monotonic()
    company_name = (ctx.company_name or "").strip() or "Unknown"
    industry = (ctx.industry or "").strip()

    # --- Phase 1: Run WebAgent and ReviewAgent in parallel ---
    logger.info("Pipeline phase 1: WebAgent + ReviewAgent")
    phase1_results = await asyncio.gather(
        web_agent(website_url, company_name),
        review_agent(company_name, website_url),
        return_exceptions=True,
    )

    web_result = (
        phase1_results[0]
        if not isinstance(phase1_results[0], Exception)
        else AgentResult(
            agent="WebAgent", success=False, duration_ms=0, error=str(phase1_results[0])
        )
    )
    review_result = (
        phase1_results[1]
        if not isinstance(phase1_results[1], Exception)
        else AgentResult(
            agent="ReviewAgent", success=False, duration_ms=0, error=str(phase1_results[1])
        )
    )

    logger.info(
        "Phase 1 done: WebAgent=%s (%dms), ReviewAgent=%s (%dms)",
        "OK" if web_result.success else "FAIL",
        web_result.duration_ms,
        "OK" if review_result.success else "FAIL",
        review_result.duration_ms,
    )

    # --- Phase 2: Run remaining agents in parallel ---
    # Pass competitor mentions from ReviewAgent to CompetitorAgent
    competitor_mentions = []
    if review_result.success and review_result.fields.get("competitor_mentions"):
        competitor_mentions = _coerce_list(review_result.fields["competitor_mentions"])

    logger.info("Pipeline phase 2: CRMAgent + SocialAgent + SearchAgent + CompetitorAgent")
    phase2_results = await asyncio.gather(
        crm_agent(organization_id, _DEFAULT_DEEP_CRM_TIMELINE_DAYS),
        social_agent(company_name, industry),
        search_agent(company_name, industry, website_url),
        competitor_agent(company_name, industry, competitor_mentions),
        return_exceptions=True,
    )

    crm_result = (
        phase2_results[0]
        if not isinstance(phase2_results[0], Exception)
        else AgentResult(
            agent="CRMAgent", success=False, duration_ms=0, error=str(phase2_results[0])
        )
    )
    social_result = (
        phase2_results[1]
        if not isinstance(phase2_results[1], Exception)
        else AgentResult(
            agent="SocialAgent", success=False, duration_ms=0, error=str(phase2_results[1])
        )
    )
    search_result = (
        phase2_results[2]
        if not isinstance(phase2_results[2], Exception)
        else AgentResult(
            agent="SearchAgent", success=False, duration_ms=0, error=str(phase2_results[2])
        )
    )
    competitor_result = (
        phase2_results[3]
        if not isinstance(phase2_results[3], Exception)
        else AgentResult(
            agent="CompetitorAgent", success=False, duration_ms=0, error=str(phase2_results[3])
        )
    )

    logger.info(
        "Phase 2 done: CRMAgent=%s (%dms), SocialAgent=%s (%dms), "
        "SearchAgent=%s (%dms), CompetitorAgent=%s (%dms)",
        "OK" if crm_result.success else "FAIL",
        crm_result.duration_ms,
        "OK" if social_result.success else "FAIL",
        social_result.duration_ms,
        "OK" if search_result.success else "FAIL",
        search_result.duration_ms,
        "OK" if competitor_result.success else "FAIL",
        competitor_result.duration_ms,
    )

    all_results = [
        web_result,
        review_result,
        social_result,
        search_result,
        competitor_result,
        crm_result,
    ]
    successful = [r for r in all_results if r.success]
    logger.info(
        "Pipeline complete: %d/%d agents succeeded in %.1fs total",
        len(successful),
        len(all_results),
        time.monotonic() - pipeline_start,
    )

    # --- Merge ---
    merged = merge_agent(all_results, ctx)

    # --- Persist ---
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            _set_dna_enrichment_status(organization_id, "failed", "Organization not found")
            return

        cname = str((org.name or company_name) or "").strip() or company_name
        ind_v = (industry or (org.industry or "Other")).strip() or "Other"

        if website_url and str(website_url).strip():
            cw = str(website_url).strip()
        else:
            cw = ((org.settings or {}).get("company_website") or "") or None

        # company_dna
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if not dna:
            dna = CompanyDna(organization_id=organization_id, company_name=cname)
            db.add(dna)
            db.flush()

        dna.company_name = cname
        dna.industry = ind_v
        dna.company_description = merged["company_description"] or None
        dna.company_one_pager = merged["company_one_pager"] or None
        dna.icp_description = merged["icp_description"] or None
        # Health ICP dim reads icp_profile — keep structured ICP in sync with narrative.
        icp_prof = dna.icp_profile if isinstance(dna.icp_profile, dict) else {}
        icp_desc = (merged.get("icp_description") or "").strip()
        if icp_desc and not str(icp_prof.get("description") or "").strip():
            icp_prof = {**icp_prof, "description": icp_desc[:4000]}
        roles = merged.get("prospect_roles") or []
        if isinstance(roles, list) and roles and not str(icp_prof.get("buyer_role") or "").strip():
            icp_prof = {**icp_prof, "buyer_role": str(roles[0])[:240]}
        dna.icp_profile = icp_prof
        # Health product dim reads product_description — don't only write HatchConfig.
        pd = (merged.get("product_description") or "").strip()
        if pd:
            dna.product_description = pd[:16000]
        dna.prospect_roles = merged["prospect_roles"]
        dna.sales_methodology = merged["sales_methodology"] or None
        if cw:
            dna.company_website = str(cw).strip() or None

        prev_ins = dna.ai_insights if isinstance(dna.ai_insights, dict) else {}
        merged["ai_insights"]["deep_enrichment"] = {
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "pipeline_duration_sec": round(time.monotonic() - pipeline_start, 1),
            "agents_succeeded": [r.agent for r in successful],
            "agents_failed": [r.agent for r in all_results if not r.success],
        }
        dna.ai_insights = {**prev_ins, **merged["ai_insights"]}
        db.flush()

        # hatch_config
        config = (
            db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        )
        if not config:
            config = HatchConfig(organization_id=organization_id)
            db.add(config)

        config.product_description = merged["product_description"] or None
        config.core_value_proposition = merged["core_value_proposition"] or None
        config.common_objections = merged["common_objections"]
        config.common_buying_scenarios = merged["common_buying_scenarios"]

        crm_insights = (
            merged.get("ai_insights", {}).get("crm_enrichment")
            if isinstance(merged.get("ai_insights"), dict)
            else None
        )
        if isinstance(crm_insights, dict) and crm_insights:
            from app.features.company_dna.crm_intelligence import apply_crm_fields_to_company_dna

            crm_fields = dict(crm_insights)
            crm_fields["crm_provider"] = crm_insights.get("provider") or "crm"
            if merged.get("common_objections"):
                crm_fields.setdefault(
                    "crm_objections",
                    _coerce_list(merged["common_objections"], max_items=40),
                )
            if merged.get("competitor_mentions"):
                crm_fields.setdefault(
                    "competitor_mentions",
                    _coerce_list(merged["competitor_mentions"], max_items=20),
                )
            apply_crm_fields_to_company_dna(dna, config, crm_fields)
        else:
            from app.features.company_dna.service import recalculate_health_scores

            dna.health_scores = recalculate_health_scores(dna)

        db.flush()

    _set_dna_enrichment_status(organization_id, "complete", None)
    logger.info(
        "deep_enrich_company complete org=%s total=%.1fs",
        organization_id,
        time.monotonic() - pipeline_start,
    )

    try:
        from app.features.hatch_admin.service import HatchAdminService

        HatchAdminService().compute_checklist_progress(organization_id)
    except Exception as e:
        logger.warning("checklist recompute after deep enrich: %s", e)

    try:
        from hatch.new_hire_program import kickoff_new_hire_program_after_dna, primary_org_user_id

        admin_id = primary_org_user_id(organization_id)
        if admin_id:
            await kickoff_new_hire_program_after_dna(organization_id, admin_id)
    except Exception:
        logger.exception(
            "Sales Ramp lesson regeneration after deep DNA enrich failed org=%s",
            organization_id,
        )
