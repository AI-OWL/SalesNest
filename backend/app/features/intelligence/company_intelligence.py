"""
KIA / OEM-style company intelligence (cached JSON on Organization.settings).

Per-market location scans (geocoding + LLM) live in `location_resolver.py`,
`location_intel_service.py`, and `/api/intelligence/location/*` routes.
"""

from __future__ import annotations

import asyncio
import io
import json
import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Any

from app.database import get_db_session
from app.features.hatch_ai.llm import openai_chat_json, perplexity_kia_us_market_pulse
from app.models.organizations import Organization

logger = logging.getLogger(__name__)

_TASKS: dict[str, dict[str, Any]] = {}
_CACHE: dict[str, Any] = {}

# User-uploaded PDF/DOCX for research brief grounding (per org, per company_id slug)
MAX_RESEARCH_CONTEXT_CHARS = 90_000


def extract_text_from_upload(filename: str, raw: bytes) -> str:
    """Extract plain text from PDF or DOCX uploads for AI grounding."""
    fn = (filename or "").lower()
    if not raw:
        raise ValueError("Empty file")
    if fn.endswith(".pdf"):
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(raw))
        parts: list[str] = []
        for page in reader.pages:
            try:
                parts.append(page.extract_text() or "")
            except Exception:
                continue
        return "\n".join(parts).strip()
    if fn.endswith(".docx"):
        from docx import Document

        doc = Document(io.BytesIO(raw))
        return "\n".join(p.text for p in doc.paragraphs if p.text).strip()
    raise ValueError("Unsupported format — use PDF or DOCX")


def _invalidate_manager_brief(org_id: str, company_id: str) -> None:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org:
            return
        settings = dict(org.settings or {})
        briefs = dict(settings.get("manager_research_briefs") or {})
        briefs.pop(company_id, None)
        settings["manager_research_briefs"] = briefs
        org.settings = settings
        db.flush()


def get_research_upload_meta(org_id: str, company_id: str) -> dict[str, Any] | None:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org or not org.settings:
            return None
        bucket = (org.settings or {}).get("company_research_uploads") or {}
        if not isinstance(bucket, dict):
            return None
        entry = bucket.get(company_id)
        return entry if isinstance(entry, dict) else None


def get_research_context_text(org_id: str, company_id: str) -> str:
    meta = get_research_upload_meta(org_id, company_id)
    if not meta:
        return ""
    t = meta.get("combined_text")
    return t.strip() if isinstance(t, str) else ""


def append_research_context_upload(
    org_id: str, company_id: str, filename: str, extracted_text: str
) -> dict[str, Any]:
    """Append extracted text; cap total size; invalidate cached brief so owner regenerates."""
    snippet = (extracted_text or "").strip()
    if not snippet:
        raise ValueError("No extractable text in file")

    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org:
            raise ValueError("Organization not found")
        settings = dict(org.settings or {})
        bucket = dict(settings.get("company_research_uploads") or {})
        entry = dict(bucket.get(company_id) or {})
        prev = (entry.get("combined_text") or "").strip()
        header = f"\n\n--- FILE: {filename} ---\n"
        merged = (prev + header + snippet).strip()
        if len(merged) > MAX_RESEARCH_CONTEXT_CHARS:
            merged = merged[:MAX_RESEARCH_CONTEXT_CHARS] + "\n\n[TRUNCATED_TO_MAX_CONTEXT]"

        files = list(entry.get("files") or [])
        files.append(
            {
                "name": filename,
                "chars": len(snippet),
                "added_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        entry["combined_text"] = merged
        entry["files"] = files
        entry["updated_at"] = datetime.now(timezone.utc).isoformat()
        bucket[company_id] = entry
        settings["company_research_uploads"] = bucket
        org.settings = settings
        db.flush()

    _invalidate_manager_brief(org_id, company_id)
    return entry


def clear_research_context(org_id: str, company_id: str) -> None:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org:
            return
        settings = dict(org.settings or {})
        bucket = dict(settings.get("company_research_uploads") or {})
        bucket.pop(company_id, None)
        settings["company_research_uploads"] = bucket
        org.settings = settings
        db.flush()
    _invalidate_manager_brief(org_id, company_id)


def _company_display_name(company_id: str) -> str:
    s = (company_id or "company").strip().replace("-", " ").strip()
    return s.title() if s else "Automotive OEM"


async def _synthesize_kia_report(location: str | None, company_id: str = "kia") -> dict[str, Any]:
    display = _company_display_name(company_id)
    loc = (
        f" Optional regional lens (national report still required): {location}." if location else ""
    )
    system = (
        "You are an automotive industry analyst. Return ONLY valid JSON with keys: "
        "company_name, generated_at, data_freshness, executive_summary, market_position, "
        "headline_insights (array of 5 strings), quarterly_financials (array of objects with "
        "period, revenue_usd_billions, operating_profit_usd_billions, net_income_usd_billions, "
        "us_sales_units, global_sales_units, ev_sales_percentage, yoy_revenue_change_pct, "
        "yoy_us_sales_change_pct, key_events array), five_year_narrative, "
        "product_performance (array covering the FULL current U.S. KIA lineup — include every "
        "mainstream nameplate sold in the US such as Sportage, Sorento, Telluride, Forte, K5, Carnival, "
        "Niro, EV6, EV9, and any other active trims; each object: model_name, category, annual_us_sales, "
        "prior_year_us_sales_or_null, yoy_change_pct, avg_transaction_price_usd, inventory_days_supply, "
        "trend, competitive_position, key_strengths array, key_weaknesses array), "
        "rising_stars, declining_models, ev_transition_status, "
        "us_market_share_history (array of year, share_pct), us_competitive_threats, us_opportunities, "
        "location_intelligence (object or null), training_priorities, competitive_battle_cards (array), "
        "overview_ai_analysis (string, 8-12 sentences: strategic situation, EV/SUV narrative, risks, "
        "dealership-relevant implications), "
        "financial_narrative (string, 6-10 sentences interpreting trajectory and margin quality), "
        "products_narrative (string, 6-10 sentences on nameplates, mix, ATP, inventory), "
        "us_share_narrative (string, 5-8 sentences on share trend vs Toyota/Hyundai/Honda), "
        "dealer_implications (array of 8 strings: concrete actions for a KIA point in the U.S.), "
        "us_oem_share_snapshot (array of objects: brand string — MUST include KIA plus Toyota, Honda, Hyundai, "
        "Ford, GM, Subaru, Nissan, Tesla or other relevant peers, est_us_market_share_pct number, "
        "yoy_direction string, vs_kia_summary string — for KIA row summarize vs the field), "
        "competitive_usa_narrative (string, 10-14 sentences: how KIA stacks vs key mass-market rivals in "
        "the US on product cadence, incentives, brand, EV story, and dealer throughput), "
        "multi_dimension_gap_analysis (array of objects: dimension string [e.g. brand premium perception, "
        "EV narrative, SUV breadth, dealer experience consistency, incentive discipline, fleet mix], "
        "kia_vs_competitors string, why_kia_may_lag string, severity_1_5 number, "
        "ethical_and_strategic_fixes array of 3-5 strings), "
        "sales_motion_benchmark (object with keys: hyundai_dealer_motion string, toyota_dealer_motion string, "
        "honda_dealer_motion string, ford_or_domestic_reference string, typical_kia_dealer_gaps string, "
        "ethical_sales_practices_to_emulate array of strings, process_changes_for_showroom array of strings), "
        "pricing_and_targeting_strategy (object with keys: price_positioning_vs_segment string, "
        "incentive_dependency_risk string, margin_defense_moves array of strings, "
        "conquest_zip_archetypes array of strings, areas_to_avoid_price_war string), "
        "model_showroom_forecasts (array of objects: model_name, demand_outlook_12m string, "
        "confidence_1_5 number, price_band_usd string, cost_of_living_sensitivity string, "
        "segment_momentum string, predicted_fit_for_typical_suburban_buyer string, "
        "showroom_manager_actions array of 3-5 strings, risk_watchouts string), "
        "competitive_model_matrix (array of objects: segment, kia_model, rival_oem, rival_model, "
        "cross_shop_reason string, kia_advantage string, rival_advantage string, "
        "pressure_level_1_5 number, showroom_talking_points string), "
        "rival_growth_narratives (array of objects: rival_oem, growth_drivers string, "
        "us_sales_strategy_themes string, why_growing_vs_kia string, kia_counter_moves string), "
        "oem_share_trajectories (object with EXACT keys 1w, 1m, 1y, 5y — each maps to an array of objects "
        "with period_label string and numeric kia_share_pct, toyota_share_pct, hyundai_share_pct, honda_share_pct; "
        "these are estimated directional US market-share trajectories for charting: 1w has ~8 weekly points, "
        "1m has ~12 monthly points, 1y has ~8 quarterly points, 5y has ~5 annual points), "
        "stakeholder_lens (object with keys cfo, cmo, vp_sales — each a detailed string: CFO capital/margin/inventory, "
        "CMO brand/incentive/geo, VP sales floor/process/conquest — 6-10 sentences each), "
        "competitive_battle_cards (array of rich objects: competitor string, competitor_flagship_models array of strings, "
        "kia_models_that_compete array of strings, their_strength string, kia_counter string, "
        "why_they_move_volume string, insight_for_manager string, notes string). "
        "Align model_showroom_forecasts entries to product_performance nameplates where possible. "
        "Use realistic public-market style numbers; label estimates clearly in narrative fields."
    )
    user = (
        f"Produce a comprehensive U.S. automotive OEM intelligence snapshot for **{display}** "
        f"(internal slug: `{company_id}`). Follow the JSON schema; substitute the brand name where the schema "
        f"mentions KIA as the subject OEM.{loc} Figures may be estimated; label uncertainty in narrative fields."
    )
    data = await openai_chat_json(system, user, temperature=0.25, timeout=180.0)
    if not isinstance(data, dict):
        raise ValueError("Invalid synthesis")
    for key, default in (
        ("overview_ai_analysis", ""),
        ("financial_narrative", ""),
        ("products_narrative", ""),
        ("us_share_narrative", ""),
        ("competitive_usa_narrative", ""),
        ("dealer_implications", []),
        ("us_oem_share_snapshot", []),
        ("multi_dimension_gap_analysis", []),
        ("model_showroom_forecasts", []),
    ):
        if key not in data or data[key] is None:
            data[key] = default
    if not isinstance(data.get("sales_motion_benchmark"), dict):
        data["sales_motion_benchmark"] = {}
    if not isinstance(data.get("pricing_and_targeting_strategy"), dict):
        data["pricing_and_targeting_strategy"] = {}
    if not isinstance(data.get("oem_share_trajectories"), dict):
        data["oem_share_trajectories"] = {}
    tr = data["oem_share_trajectories"]
    for k in ("1w", "1m", "1y", "5y"):
        if k not in tr or not isinstance(tr[k], list):
            tr[k] = []
    data.setdefault("competitive_model_matrix", [])
    data.setdefault("rival_growth_narratives", [])
    if not isinstance(data.get("stakeholder_lens"), dict):
        data["stakeholder_lens"] = {}
    data["generated_at"] = datetime.now(timezone.utc).isoformat()
    data["research_subject"] = {"company_id": company_id, "display_name": display}
    return data


async def _synthesize_local_sales_intelligence(
    company_id: str,
    location: str,
    report: dict[str, Any],
) -> dict[str, Any]:
    """Second-pass LLM: local metro selling context, competitors, mind-map — grounded in national snapshot."""
    display = _company_display_name(company_id)
    loc = location.strip()
    if not loc:
        return {}

    snippet = json.dumps(
        {
            "executive_summary": report.get("executive_summary"),
            "headline_insights": report.get("headline_insights"),
            "market_position": report.get("market_position"),
            "product_performance": report.get("product_performance"),
            "us_opportunities": report.get("us_opportunities"),
            "us_competitive_threats": report.get("us_competitive_threats"),
            "dealer_implications": report.get("dealer_implications"),
            "competitive_battle_cards": report.get("competitive_battle_cards"),
        },
        ensure_ascii=False,
    )[:28000]

    system = (
        "You are an elite automotive retail strategist and local-market analyst. Return ONLY valid JSON. "
        "Ground recommendations in the national snapshot; add metro-specific inference for the given location. "
        "Clearly label estimates. No markdown outside JSON."
    )
    user = f"""BRAND: {display} (slug: {company_id})
LOCAL_MARKET / METRO TO ANALYZE: {loc}

NATIONAL_INTELLIGENCE_SNAPSHOT (truncated):
{snippet}

Return JSON with exactly these keys:
- local_market_summary (string, 8-14 sentences: demographics, commute, income bands, EV adoption vs national, seasonality, why this metro is distinct for selling this brand)
- what_to_sell_and_why (array of 6-10 strings: concrete showroom priorities — model/trim/angle — for THIS local market)
- ideal_buyer_personas (array of objects: persona_name, who_they_are, likely_models, messaging_hooks, where_to_find_them)
- established_local_competitors (array of objects: brand, showroom_threat, typical_cross_shop, counter_positioning, intensity_1_5)
- emerging_local_competitors (array of objects: brand_or_model, why_emerging_here, local_signal, recommended_response)
- operational_improvements (array of objects: area, observation, recommended_fix, expected_uplift)
- coaching_and_huddles (array of strings: daily floor coaching bullets tied to this market)
- risks_blind_spots_local (array of strings)
- mind_map (object with keys: title (string), nodes (array of objects: id string, label string, parent_id string or null, tier number 0=root))
  Use 12-28 nodes; root id must be "root"; parent_id null only for root."""
    out = await openai_chat_json(system, user, temperature=0.3, timeout=150.0)
    if not isinstance(out, dict):
        return {}
    out["local_market_label"] = loc
    out["generated_at"] = datetime.now(timezone.utc).isoformat()
    return out


def cache_key(org_id: str, company_id: str) -> str:
    return f"kia:{org_id}:{company_id}"


async def start_generate_task(org_id: str, company_id: str, location: str | None) -> str:
    task_id = str(uuid.uuid4())
    _TASKS[task_id] = {
        "status": "running",
        "progress_pct": 10,
        "org_id": org_id,
        "company_id": company_id,
    }

    async def _run():
        try:
            report = await _synthesize_kia_report(location, company_id)
            if location and str(location).strip():
                try:
                    local_layer = await _synthesize_local_sales_intelligence(
                        company_id, str(location).strip(), report
                    )
                    if local_layer:
                        report["local_sales_intelligence"] = local_layer
                except Exception as loc_err:
                    logger.warning("Local sales intelligence layer skipped: %s", loc_err)
                    report["local_sales_intelligence"] = {
                        "error": str(loc_err),
                        "local_market_label": str(location).strip(),
                    }
            try:
                pulse = await perplexity_kia_us_market_pulse()
                if pulse:
                    report["external_research_pulse"] = pulse
            except Exception as pulse_err:
                logger.warning("External research pulse skipped: %s", pulse_err)
            with get_db_session() as db:
                org = db.query(Organization).filter(Organization.id == org_id).first()
                if org:
                    settings = dict(org.settings or {})
                    intel = dict(settings.get("company_intelligence") or {})
                    intel[company_id] = {"report": report, "cached_at": report.get("generated_at")}
                    settings["company_intelligence"] = intel
                    org.settings = settings
                    db.flush()
            ck = cache_key(org_id, company_id)
            _CACHE[ck] = report
            _TASKS[task_id] = {"status": "complete", "progress_pct": 100, "result_key": ck}
        except Exception as e:
            logger.exception("KIA intelligence generation failed")
            _TASKS[task_id] = {"status": "failed", "progress_pct": 0, "error": str(e)}

    asyncio.create_task(_run())
    return task_id


def get_task(task_id: str) -> dict[str, Any] | None:
    return _TASKS.get(task_id)


def get_cached_report(org_id: str, company_id: str) -> dict[str, Any] | None:
    ck = cache_key(org_id, company_id)
    if ck in _CACHE:
        return _CACHE[ck]
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org or not org.settings:
            return None
        intel = (org.settings or {}).get("company_intelligence") or {}
        entry = intel.get(company_id) or {}
        r = entry.get("report")
        if isinstance(r, dict):
            _CACHE[ck] = r
            return r
    return None


async def location_intel(company_id: str, location: str) -> dict[str, Any]:
    system = "Return ONLY JSON for local automotive market analysis for KIA in the given city."
    user = f"City/region: {location}. company_id={company_id}"
    return await openai_chat_json(system, user, temperature=0.3)


MANAGER_BRIEF_TTL_SEC = 24 * 3600


def get_cached_manager_brief(org_id: str, company_id: str) -> dict[str, Any] | None:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org or not org.settings:
            return None
        briefs = (org.settings or {}).get("manager_research_briefs") or {}
        if not isinstance(briefs, dict):
            return None
        entry = briefs.get(company_id)
        if not isinstance(entry, dict):
            return None
        exp = entry.get("expires_at")
        if isinstance(exp, (int, float)) and time.time() > float(exp):
            return None
        b = entry.get("brief")
        return b if isinstance(b, dict) else None


def save_manager_brief(org_id: str, company_id: str, brief: dict[str, Any]) -> None:
    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_id).first()
        if not org:
            return
        settings = dict(org.settings or {})
        briefs = dict(settings.get("manager_research_briefs") or {})
        briefs[company_id] = {
            "brief": brief,
            "cached_at": datetime.now(timezone.utc).isoformat(),
            "expires_at": time.time() + MANAGER_BRIEF_TTL_SEC,
        }
        settings["manager_research_briefs"] = briefs
        org.settings = settings
        db.flush()


async def synthesize_manager_research_brief(
    report: dict[str, Any],
    org_dna_summary: str | None,
    supplementary_context: str | None = None,
) -> dict[str, Any]:
    """One-stop GM / owner narrative from cached intelligence JSON + optional DNA notes + uploads."""
    payload = json.dumps(report, ensure_ascii=False)[:120000]
    dna = (org_dna_summary or "").strip()[:12000]
    uploads = (supplementary_context or "").strip()[:80000]
    system = (
        "You are a principal automotive retail strategy advisor and senior sales analyst for "
        "dealership owners, GMs, and sales leaders. "
        "Return ONLY valid JSON. Ground every section in the supplied intelligence snapshot and "
        "organization context; when UPLOADED_COMPANY_MATERIALS is present, prioritize facts and "
        "positioning found there for accuracy, and reconcile with market intelligence. "
        "Where data is thin, say so and give directional guidance labeled as estimates. "
        "No markdown outside JSON."
    )
    user = f"""INTELLIGENCE_REPORT_JSON:
{payload}

ORG_CONTEXT_NOTES:
{dna if dna else "(none provided)"}

UPLOADED_COMPANY_MATERIALS (internal docs — product, finance, positioning; may be partial):
{uploads if uploads else "(none — rely on intelligence + DNA only)"}

Return JSON with exactly these keys:
- executive_headline (string, one punchy line)
- owner_summary (string, 3–5 sentences)
- document_grounding_note (string: 2-4 sentences — how uploaded materials, if any, informed or constrained this analysis)
- products_pipeline (array of objects with keys: name, role_in_lineup, demand_signal, watchouts)
- local_market_and_showroom (string: how to win in-dealer and in-market; if local_sales_intelligence exists in JSON, weave it in)
- sales_team_local_playbook (string: 8-14 sentences — what reps should emphasize, ask, and avoid on the floor THIS MONTH; tie to local buyers and competitors)
- local_competitor_watchlist (array of strings: established + emerging threats in the trade area — be specific)
- marketing_playbook (string: concise owner-facing summary — budget bands as ranges, channels, creative angles — estimates OK)
- financial_snapshot (string: revenue/margin themes; cite as estimates)
- competitive_landscape (array of strings)
- gaps_and_weaknesses (array of strings)
- improvement_roadmap (array of objects: priority 1-5, initiative, rationale, expected_impact)
- risks (array of strings)
- kpi_scorecard (array of objects: metric, target_range, why_it_matters)
- deals_to_win_next_90_days (array of strings: concrete opportunities)
- senior_sales_analyst_brain (object with keys:
    strategic_thesis (string, one sharp line),
    end_to_end_deal_motion (string, 10-18 sentences: discovery to close, trade, F&I handoff, follow-up — tailored to this brand/market),
    sales_team_must_master (array of 8-14 strings: knowledge & skills reps need to win),
    training_and_coaching_plan (array of 6-10 strings: how to upskill the floor and managers),
    manager_enablement (array of 5-8 strings: what leaders must inspect weekly),
    negotiation_and_deal_desk (string, 6-10 sentences),
    business_acceleration_levers (array of 5-8 strings: revenue, throughput, margin))
- marketing_strategy_deep_dive (object with keys:
    brand_positioning (string, 6-12 sentences),
    channel_mix (array of 6-12 strings: paid, organic, local, community — be specific),
    campaign_and_creative_themes (array of 6-10 strings),
    content_and_social_plays (array of 5-8 strings),
    measurement_and_experimentation (string, 5-8 sentences),
    ninety_day_marketing_calendar (array of 8-12 strings: sequenced, actionable))
"""
    data = await openai_chat_json(system, user, temperature=0.32, timeout=180.0)
    if not isinstance(data, dict):
        raise ValueError("Invalid brief")
    data["generated_at"] = datetime.now(timezone.utc).isoformat()
    # Soft defaults so older clients / partial parses never break
    if not isinstance(data.get("senior_sales_analyst_brain"), dict):
        data["senior_sales_analyst_brain"] = {}
    if not isinstance(data.get("marketing_strategy_deep_dive"), dict):
        data["marketing_strategy_deep_dive"] = {}
    if not data.get("document_grounding_note"):
        data["document_grounding_note"] = (
            "No internal document bundle was supplied, or materials did not change the narrative materially."
        )
    return data
