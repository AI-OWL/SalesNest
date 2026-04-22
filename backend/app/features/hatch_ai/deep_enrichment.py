"""
Post-onboarding deep Company DNA + Hatch product-context enrichment.

Collects public website text, web search results, and optional LinkedIn company
content, then runs a single structured OpenAI JSON extraction.

Status is stored on Organization.settings["dna_deep_enrichment"].
"""

from __future__ import annotations

import asyncio
import logging
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse
from uuid import UUID

from app.database import get_db_session
from app.features.hatch_ai.llm import openai_chat_json
from app.features.intelligence.search.providers import get_search_service
from app.features.intelligence.search.scraper import get_scraper
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig
from app.models.organizations import Organization

logger = logging.getLogger(__name__)

SETTINGS_KEY = "dna_deep_enrichment"

# --- Status helpers (read/write Organization.settings) ---


def get_dna_enrichment_status(organization_id: UUID) -> Dict[str, Any]:
    """Return status dict for API: status, updated_at, error (optional)."""
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            return {
                "status": "not_started",
                "updated_at": None,
                "error": None,
            }
        raw = (org.settings or {}).get(SETTINGS_KEY)
        if not raw or not isinstance(raw, dict):
            return {
                "status": "not_started",
                "updated_at": None,
                "error": None,
            }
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
        # SQLAlchemy JSONB in-place update quirk: assign new dict
        db.add(org)
        # commit via context manager


def _set_dna_enrichment_status(
    organization_id: UUID,
    status: str,
    error: Optional[str] = None,
) -> None:
    """
    Update org settings with enrichment status. Never raises — callers rely on
    this to escape pending when the pipeline itself fails.
    """
    ts = datetime.now(timezone.utc).isoformat()
    try:
        _merge_org_settings(
            organization_id,
            {"status": status, "updated_at": ts, "error": error},
        )
    except Exception:
        logger.exception(
            "Failed to write dna_enrichment status=%s for org %s; error payload was: %s",
            status,
            organization_id,
            (error or "")[:500],
        )


# Max wall time for the whole extraction path (scrape + search + OpenAI + DB).
_DEEP_ENRICH_BODY_TIMEOUT_SEC = 1200.0


def mark_dna_enrichment_pending(organization_id: UUID) -> None:
    """Synchronous: call from HTTP layer so clients can poll `pending` before the worker starts."""
    _set_dna_enrichment_status(organization_id, "pending", None)


def report_dna_enrichment_failure(organization_id: UUID, message: str) -> None:
    """
    For callers outside deep_enrich_company (e.g. background entrypoints) when the
    job never reaches the inner try/except.
    """
    _set_dna_enrichment_status(organization_id, "failed", (message or "unknown")[:2000])


# --- Onboarding input bundle ---


@dataclass
class OnboardingContext:
    company_name: str
    industry: str
    what_selling: str
    who_you_sell_to: str = ""


# --- Web + search collection ---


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


async def _scrape_website_pages_async(base_url: str) -> str:
    paths = ("/", "/about", "/about-us", "/product", "/products", "/pricing")
    scraper = get_scraper()
    out: List[str] = []

    async def fetch(path: str) -> None:
        url = base_url.rstrip("/") + (path if path != "/" else "/")
        try:
            body = await scraper.fetch_page(url)
            if body and not _is_error_page(body):
                out.append(f"--- PAGE {path} ---\n{body[:18_000]}")
        except Exception as e:  # noqa: BLE001
            logger.debug("scrape %s: %s", path, e)

    # return_exceptions: one bad URL does not fail the whole gather
    results = await asyncio.gather(
        *[fetch(p) for p in paths], return_exceptions=True
    )
    for i, r in enumerate(results):
        if isinstance(r, Exception):
            logger.debug("scrape path %s: %s", paths[i], r)
    return "\n".join(out)[:30_000]


async def _search_snippets(queries: List[Tuple[str, int]]) -> str:
    """Run web searches; return concatenated title/snippet blocks."""
    svc = get_search_service()
    if not svc.available_providers:
        return "(No search API keys configured.)"

    blocks: List[str] = []
    for q, n in queries:
        try:
            results = await svc.search(q, max_results=n)
        except Exception as e:  # noqa: BLE001
            logger.warning("search failed %s: %s", q, e)
            continue
        lines = [f"Query: {q}"]
        for r in results[:n]:
            lines.append(f"- {r.title} | {r.url}\n  {r.snippet or ''}")
        blocks.append("\n".join(lines))
    return "\n\n".join(blocks)[:20_000]


def _first_linkedin_company_url(snippets: str) -> Optional[str]:
    m = re.search(
        r"https?://([a-z]*\.)?linkedin\.com/company/[A-Za-z0-9._%-]+",
        snippets,
        re.I,
    )
    if m:
        u = m.group(0)
        u = re.split(r'[\s)"\']', u)[0]
        return u.rstrip(").,;].")
    return None


# --- Extraction + persistence ---


def _default_confidence() -> Dict[str, str]:
    keys = [
        "company_description",
        "company_one_pager",
        "industry",
        "icp_description",
        "prospect_roles",
        "sales_methodology",
        "product_description",
        "core_value_proposition",
        "common_objections",
        "common_buying_scenarios",
    ]
    return {k: "low" for k in keys}


def _coerce_confidence(
    raw: Any,
) -> Dict[str, str]:
    out = _default_confidence()
    if not isinstance(raw, dict):
        return out
    for k, v in raw.items():
        s = str(v).lower() if v is not None else "low"
        if s in ("high", "medium", "low"):
            out[k] = s
    return out


async def deep_enrich_company(
    organization_id: UUID,
    website_url: Optional[str],
    ctx: OnboardingContext,
) -> None:
    """
    Full async pipeline. Updates org status to pending at entry (idempotent);
    on success writes CompanyDna + HatchConfig; on error sets status failed.
    """
    from app.config import settings

    try:
        logger.info("deep_enrich_company start org=%s", organization_id)
        _set_dna_enrichment_status(organization_id, "pending", None)

        if not settings.OPENAI_API_KEY:
            _set_dna_enrichment_status(
                organization_id,
                "failed",
                "OPENAI_API_KEY not configured",
            )
            return

        await asyncio.wait_for(
            _run_deep_enrich_body(organization_id, website_url, ctx),
            timeout=_DEEP_ENRICH_BODY_TIMEOUT_SEC,
        )
    except asyncio.TimeoutError:
        msg = (
            f"Enrichment pipeline exceeded {_DEEP_ENRICH_BODY_TIMEOUT_SEC:.0f}s "
            "(network scrape, search, or model call). Try again with a public website or check API health."
        )
        logger.error("deep_enrich timeout org=%s", organization_id)
        _set_dna_enrichment_status(organization_id, "failed", msg)
    except Exception as e:  # noqa: BLE001
        logger.exception("deep_enrich unexpected failure org=%s", organization_id)
        _set_dna_enrichment_status(organization_id, "failed", str(e)[:2000])


async def _run_deep_enrich_body(
    organization_id: UUID,
    website_url: Optional[str],
    ctx: OnboardingContext,
) -> None:
    base = _normalize_base_url(website_url)
    company_n = (ctx.company_name or "").strip() or "Unknown"
    ind = (ctx.industry or "").strip()
    wts = (ctx.what_selling or "").strip()
    wyt = (ctx.who_you_sell_to or "").strip()

    website_blob = ""
    if base:
        try:
            website_blob = await _scrape_website_pages_async(base)
        except Exception as e:  # noqa: BLE001
            logger.warning("website scrape cluster failed: %s", e)

    search_block = await _search_snippets(
        [
            (f'"{company_n}" site:linkedin.com/company', 5),
            (f'"{company_n}" {ind} latest news', 5),
            (f'"{company_n}" {ind} customer reviews', 4),
            (f'"{company_n}" {ind} competitors OR alternatives', 4),
        ]
    )

    linkedin_blob = ""
    li_url = _first_linkedin_company_url(search_block)
    if li_url:
        try:
            raw_li = await asyncio.wait_for(
                get_scraper().fetch_page(li_url),
                timeout=90.0,
            )
            if raw_li and not _is_error_page(raw_li):
                linkedin_blob = f"--- LINKEDIN PAGE ---\n{raw_li[:10_000]}"
        except (asyncio.TimeoutError, Exception) as e:  # noqa: BLE001
            logger.info("LinkedIn company fetch failed: %s", e)

    user_blob = f"""## Onboarding (trust but verify)
Company name: {company_n}
Industry: {ind}
What they sell: {wts}
Who they sell to: {wyt or "(not provided)"}
Website: {base or website_url or "(not provided)"}

## Website pages (if any)
{website_blob or "(not scraped; missing website or pages unreachable)"}

## Public web search snippets
{search_block or "(search unavailable)"}

## LinkedIn company (if any)
{linkedin_blob or "(not found or blocked)"}
"""

    system = """You are a B2B sales intelligence analyst. Using ONLY the provided
materials and reasonable general knowledge about public companies, extract a unified
Hatch program profile. Return valid JSON only (no markdown), matching the schema
requested by the user. Prefer facts grounded in the sources; when inferring, lower
the associated field_confidence. prospect_roles: 3-8 distinct buyer titles. common_objections:
3-6 strings. common_buying_scenarios: 3-6 short scenario labels (e.g. "Inbound demo request")."""

    user_prompt = f"""Extract a profile. Materials follow.

{user_blob[:85_000]}

Return a JSON object with this shape:
{{
  "company_description": "string, 2-4 sentences: what the business does for customers",
  "company_one_pager": "string, sharp differentiation / why you win, 1-2 short paragraphs max",
  "industry": "string, single short industry / vertical label",
  "icp_description": "string, ideal customer profile, 2-5 sentences",
  "prospect_roles": ["string role titles, e.g. VP Sales", "..."],
  "sales_methodology": "string describing the likely sales motion (1-3 sentences); may blend frameworks in plain text",
  "product_description": "string: what the product or service is and the outcome for buyers (for training modules)",
  "core_value_proposition": "string: the core value vs alternatives",
  "common_objections": ["string", "..."],
  "common_buying_scenarios": ["string", "..."],
  "field_confidence": {{
     "company_description": "high|medium|low",
     "company_one_pager": "high|medium|low",
     "industry": "high|medium|low",
     "icp_description": "high|medium|low",
     "prospect_roles": "high|medium|low",
     "sales_methodology": "high|medium|low",
     "product_description": "high|medium|low",
     "core_value_proposition": "high|medium|low",
     "common_objections": "high|medium|low",
     "common_buying_scenarios": "high|medium|low"
  }}
}}

If data is missing, use best effort with "low" confidence. Never return null; use empty strings or []."""

    try:
        extracted = await openai_chat_json(
            system,
            user_prompt,
            model="gpt-4o-mini",
            temperature=0.25,
            timeout=120.0,
        )
    except Exception as e:  # noqa: BLE001
        logger.exception("deep_enrich openai failed org=%s", organization_id)
        _set_dna_enrichment_status(organization_id, "failed", str(e)[:2000])
        return

    conf = _coerce_confidence(extracted.get("field_confidence"))
    pr = extracted.get("prospect_roles")
    if not isinstance(pr, list) or not pr:
        pr = [f"{ind} decision maker" if ind else "Economic buyer"]
    pr = [str(x).strip() for x in pr[:10] if str(x).strip()]
    if not pr:
        pr = ["Economic buyer"]

    objections = extracted.get("common_objections")
    if not isinstance(objections, list):
        objections = []
    objections = [str(x)[:500] for x in objections if str(x).strip()][:12]

    scenarios = extracted.get("common_buying_scenarios")
    if not isinstance(scenarios, list):
        scenarios = []
    scenarios = [str(x)[:300] for x in scenarios if str(x).strip()][:12]

    if not objections:
        objections = [
            "We already have a solution in place",
            "Budget is tight this quarter",
            "Need to loop in other stakeholders",
        ]
    if not scenarios:
        scenarios = [
            "First discovery call",
            "Follow-up after demo",
            "Competitive replacement conversation",
        ]

    # --- Persist ---
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            _set_dna_enrichment_status(organization_id, "failed", "Organization not found")
            return

        cname = str((org.name or company_n) or "").strip() or company_n

        ind_v = (str(extracted.get("industry") or ind or org.industry or "Other") or "Other").strip()
        if website_url and str(website_url).strip():
            cw = str(website_url).strip()
        else:
            cw = ((org.settings or {}).get("company_website") or "") or None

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
        dna.company_description = str(extracted.get("company_description") or "") or None
        dna.company_one_pager = str(extracted.get("company_one_pager") or "") or None
        dna.icp_description = str(extracted.get("icp_description") or "") or None
        dna.prospect_roles = pr
        dna.sales_methodology = str(extracted.get("sales_methodology") or "") or None
        if cw:
            dna.company_website = str(cw).strip() or None

        prev_ins = dna.ai_insights if isinstance(dna.ai_insights, dict) else {}
        dna.ai_insights = {
            **prev_ins,
            "field_confidence": conf,
            "deep_enrichment": {
                "completed_at": datetime.now(timezone.utc).isoformat(),
                "sources": {
                    "website_scraped": bool(website_blob.strip()),
                    "search_used": True,
                    "linkedin_page": li_url,
                },
            },
        }
        db.flush()

        config = (
            db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        )
        if not config:
            config = HatchConfig(organization_id=organization_id)
            db.add(config)
        config.product_description = str(extracted.get("product_description") or "") or None
        config.core_value_proposition = str(extracted.get("core_value_proposition") or "") or None
        if objections:
            config.common_objections = objections
        if scenarios:
            config.common_buying_scenarios = scenarios
        db.flush()

    _set_dna_enrichment_status(organization_id, "complete", None)
    logger.info("deep_enrich_company complete org=%s", organization_id)

    try:
        from app.features.hatch_admin.service import HatchAdminService

        HatchAdminService().compute_checklist_progress(organization_id)
    except Exception as e:  # noqa: BLE001
        logger.warning("checklist recompute after deep enrich: %s", e)
