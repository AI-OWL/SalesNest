"""
Multi-agent Company DNA enrichment pipeline.

Five specialized agents run in parallel, each scraping different sources
with focused extraction prompts. A MergeAgent combines all outputs into
the final company_dna and hatch_config write.

Agents:
  WebAgent       — company website pages
  ReviewAgent    — G2, Capterra, Trustpilot reviews
  SocialAgent    — Reddit mentions and discussions
  SearchAgent    — LinkedIn, news, job postings
  CompetitorAgent — competitor positioning and weaknesses

Status stored on Organization.settings["dna_deep_enrichment"].
"""

from __future__ import annotations

import asyncio
import logging
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.features.hatch_ai.llm import openai_chat_json
from app.features.intelligence.search.providers import get_search_service
from app.features.intelligence.search.scraper import get_scraper
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig
from app.models.organizations import Organization

logger = logging.getLogger(__name__)

SETTINGS_KEY = "dna_deep_enrichment"
_DEEP_ENRICH_BODY_TIMEOUT_SEC = 1200.0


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
            agent=agent_name, success=False, duration_ms=t(),
            error="No website URL provided",
        )

    base = _normalize_base_url(website_url)
    if not base:
        return AgentResult(
            agent=agent_name, success=False, duration_ms=t(),
            error="Could not normalize website URL",
        )

    try:
        paths = ["/", "/about", "/about-us", "/product", "/products", "/pricing"]
        urls = [base.rstrip("/") + p for p in paths]
        website_text = await _fetch_pages(urls, max_chars_each=15_000)

        if not website_text.strip():
            return AgentResult(
                agent=agent_name, success=False, duration_ms=t(),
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
            system, user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(website_text))
        return AgentResult(
            agent=agent_name, success=True, duration_ms=t(),
            fields=extracted, confidence=conf,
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
                agent=agent_name, success=False, duration_ms=t(),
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
            system, user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(review_text))
        return AgentResult(
            agent=agent_name, success=True, duration_ms=t(),
            fields=extracted, confidence=conf,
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
            f'{industry} sales training problems reddit',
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
                agent=agent_name, success=False, duration_ms=t(),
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
            system, user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(social_text))
        return AgentResult(
            agent=agent_name, success=True, duration_ms=t(),
            fields=extracted, confidence=conf,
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
            f'{company_name} {industry} sales representative job posting',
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
                raw = await asyncio.wait_for(
                    get_scraper().fetch_page(li_url), timeout=45.0
                )
                if raw and not _is_error_page(raw):
                    linkedin_text = f"--- LINKEDIN ---\n{raw[:10_000]}"
            except Exception as e:
                logger.debug("LinkedIn fetch failed: %s", e)

        combined = (search_text + "\n\n" + linkedin_text).strip()

        if not combined or len(combined) < 100:
            return AgentResult(
                agent=agent_name, success=False, duration_ms=t(),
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
            system, user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(combined))
        return AgentResult(
            agent=agent_name, success=True, duration_ms=t(),
            fields=extracted, confidence=conf,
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
            f'{company_name} vs competitors {industry}',
            f'{company_name} alternatives comparison',
            f'{industry} top tools comparison',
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
                agent=agent_name, success=False, duration_ms=t(),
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
            system, user_prompt,
            model=settings.ENRICHMENT_MODEL,
            temperature=0.2,
            timeout=90.0,
        )

        conf = extracted.pop("field_confidence", {})
        logger.info("%s complete: %dms, %d chars processed", agent_name, t(), len(comp_text))
        return AgentResult(
            agent=agent_name, success=True, duration_ms=t(),
            fields=extracted, confidence=conf,
            raw_text_length=len(comp_text),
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
        r for r in agent_results
        if r.success and r.fields.get(field) and r.confidence.get(field)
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

    def _get(*sources_and_keys: Tuple[Optional[AgentResult], str]) -> str:
        for src, key in sources_and_keys:
            if src and src.fields.get(key):
                return _coerce_str(src.fields[key])
        return ""

    # --- Core DNA fields ---
    company_description = _get(
        (web, "company_description"),
        (search, "linkedin_description"),
    ) or f"{ctx.company_name} offers {ctx.what_selling or ctx.industry + ' solutions'} for B2B teams."

    company_one_pager = _get(
        (web, "company_one_pager"),
    ) or ""

    icp_description = _get(
        (web, "icp_description"),
    ) or (f"B2B companies in {ctx.industry} looking for {ctx.what_selling}." if ctx.industry else "")

    prospect_roles_raw = []
    if web and web.fields.get("prospect_roles"):
        prospect_roles_raw.extend(_coerce_list(web.fields["prospect_roles"]))
    if search and search.fields.get("hiring_signals"):
        prospect_roles_raw.extend(_coerce_list(search.fields["hiring_signals"]))
    prospect_roles = list(dict.fromkeys(prospect_roles_raw))[:8]
    if not prospect_roles:
        prospect_roles = [f"{ctx.industry} Decision Maker" if ctx.industry else "Economic Buyer"]

    sales_methodology = _get(
        (search, "sales_methodology"),
        (web, "company_one_pager"),
    ) or ""

    product_description = _get(
        (web, "product_description"),
    ) or ctx.what_selling or ""

    core_value_proposition = _get(
        (web, "core_value_proposition"),
    ) or ""

    # --- Objections: union of ReviewAgent + SocialAgent (ReviewAgent priority) ---
    all_objections: List[str] = []
    if review and review.fields.get("common_objections"):
        all_objections.extend(_coerce_list(review.fields["common_objections"], max_items=8))
    if social and social.fields.get("social_objections"):
        all_objections.extend(_coerce_list(social.fields["social_objections"], max_items=4))
    all_objections = list(dict.fromkeys(all_objections))[:12]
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

    # --- Competitor mentions: union from review + competitor agents ---
    competitor_mentions: List[str] = []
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
        "common_objections": "high" if (review and review.success) else "low",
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
        ai_insights["recurring_complaints"] = _coerce_list(social.fields.get("recurring_complaints", []))
        ai_insights["competitor_comparisons"] = _coerce_list(social.fields.get("competitor_comparisons", []))
    if competitor and competitor.success:
        ai_insights["battle_card_points"] = _coerce_list(competitor.fields.get("battle_card_points", []))
        ai_insights["competitor_weaknesses"] = _coerce_list(competitor.fields.get("competitor_weaknesses", []))
        ai_insights["competitive_positioning"] = _coerce_str(competitor.fields.get("competitive_positioning"))
    if search and search.success:
        ai_insights["recent_news"] = _coerce_list(search.fields.get("recent_news", []))
        ai_insights["hiring_signals"] = _coerce_list(search.fields.get("hiring_signals", []))
        ai_insights["company_stage"] = _coerce_str(search.fields.get("company_stage"))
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

    web_result = phase1_results[0] if not isinstance(phase1_results[0], Exception) else AgentResult(agent="WebAgent", success=False, duration_ms=0, error=str(phase1_results[0]))
    review_result = phase1_results[1] if not isinstance(phase1_results[1], Exception) else AgentResult(agent="ReviewAgent", success=False, duration_ms=0, error=str(phase1_results[1]))

    logger.info(
        "Phase 1 done: WebAgent=%s (%dms), ReviewAgent=%s (%dms)",
        "OK" if web_result.success else "FAIL", web_result.duration_ms,
        "OK" if review_result.success else "FAIL", review_result.duration_ms,
    )

    # --- Phase 2: Run remaining agents in parallel ---
    # Pass competitor mentions from ReviewAgent to CompetitorAgent
    competitor_mentions = []
    if review_result.success and review_result.fields.get("competitor_mentions"):
        competitor_mentions = _coerce_list(review_result.fields["competitor_mentions"])

    logger.info("Pipeline phase 2: SocialAgent + SearchAgent + CompetitorAgent")
    phase2_results = await asyncio.gather(
        social_agent(company_name, industry),
        search_agent(company_name, industry, website_url),
        competitor_agent(company_name, industry, competitor_mentions),
        return_exceptions=True,
    )

    social_result = phase2_results[0] if not isinstance(phase2_results[0], Exception) else AgentResult(agent="SocialAgent", success=False, duration_ms=0, error=str(phase2_results[0]))
    search_result = phase2_results[1] if not isinstance(phase2_results[1], Exception) else AgentResult(agent="SearchAgent", success=False, duration_ms=0, error=str(phase2_results[1]))
    competitor_result = phase2_results[2] if not isinstance(phase2_results[2], Exception) else AgentResult(agent="CompetitorAgent", success=False, duration_ms=0, error=str(phase2_results[2]))

    logger.info(
        "Phase 2 done: SocialAgent=%s (%dms), SearchAgent=%s (%dms), CompetitorAgent=%s (%dms)",
        "OK" if social_result.success else "FAIL", social_result.duration_ms,
        "OK" if search_result.success else "FAIL", search_result.duration_ms,
        "OK" if competitor_result.success else "FAIL", competitor_result.duration_ms,
    )

    all_results = [web_result, review_result, social_result, search_result, competitor_result]
    successful = [r for r in all_results if r.success]
    logger.info(
        "Pipeline complete: %d/%d agents succeeded in %.1fs total",
        len(successful), len(all_results),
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
        dna = (
            db.query(CompanyDna)
            .filter(CompanyDna.organization_id == organization_id)
            .first()
        )
        if not dna:
            dna = CompanyDna(organization_id=organization_id, company_name=cname)
            db.add(dna)
            db.flush()

        dna.company_name = cname
        dna.industry = ind_v
        dna.company_description = merged["company_description"] or None
        dna.company_one_pager = merged["company_one_pager"] or None
        dna.icp_description = merged["icp_description"] or None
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
            db.query(HatchConfig)
            .filter(HatchConfig.organization_id == organization_id)
            .first()
        )
        if not config:
            config = HatchConfig(organization_id=organization_id)
            db.add(config)

        config.product_description = merged["product_description"] or None
        config.core_value_proposition = merged["core_value_proposition"] or None
        config.common_objections = merged["common_objections"]
        config.common_buying_scenarios = merged["common_buying_scenarios"]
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