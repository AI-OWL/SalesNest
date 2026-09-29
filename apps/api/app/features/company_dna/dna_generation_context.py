"""
Rich Company Information + web/source context for library courses and Hatch module generation.

Pulls structured profile, one-pager, playbook, CRM, web URLs, and ai_insights (reviews, scrape)
so module outlines and screen content are grounded in real company data — not generic placeholders.
"""

from __future__ import annotations

import json
from typing import Any, Dict, List
from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.admin_brief import read_admin_brief_from_insights
from app.features.company_dna.crm_intelligence import format_crm_intelligence_block
from app.features.company_dna.schemas import CompanyDnaWire, _coerce_icp, _coerce_source_files
from app.features.company_dna.service import CompanyDnaSalesnestService
from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig

_MAX = 12_000


def _clip(s: str | None, n: int) -> str:
    t = (s or "").strip()
    if len(t) <= n:
        return t
    return t[: n - 1] + "…"


def _web_and_doc_sources(source_files: List[Dict[str, Any]]) -> tuple[List[str], List[str]]:
    """Return (web_lines, doc_lines) from source_files registry."""
    web: List[str] = []
    docs: List[str] = []
    for item in source_files:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "Source").strip()
        url = str(item.get("url") or "").strip()
        st = str(item.get("source") or "").lower()
        typ = str(item.get("type") or "").lower()
        if typ == "url" or st == "web":
            line = f"- {name}"
            if url:
                line += f" ({url})"
            web.append(line)
        elif typ in ("pdf", "doc", "docx", "text") or st == "upload":
            docs.append(f"- {name}")
    return web[:12], docs[:12]


def _insights_web_excerpt(ai_insights: dict | None) -> str:
    if not ai_insights or not isinstance(ai_insights, dict):
        return ""
    bits: List[str] = []
    for key in (
        "website_summary",
        "web_summary",
        "positioning_summary",
        "market_position",
        "analyst_snapshot",
        "company_snapshot",
    ):
        val = ai_insights.get(key)
        if isinstance(val, str) and val.strip():
            bits.append(f"{key}: {_clip(val, 800)}")
    reviews = ai_insights.get("review_themes") or ai_insights.get("reviews_summary")
    if isinstance(reviews, str) and reviews.strip():
        bits.append(f"Review themes: {_clip(reviews, 600)}")
    elif isinstance(reviews, list):
        joined = "; ".join(str(x) for x in reviews[:6] if str(x).strip())
        if joined:
            bits.append(f"Review themes: {_clip(joined, 600)}")
    return "\n".join(bits)


def build_full_generation_context(organization_id: UUID) -> str:
    """Load DNA + Hatch config from DB and return one prompt-ready context block."""
    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        config = (
            db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
        )
        if not dna:
            return "No Company Information on file yet — use uploaded files and website during onboarding."

        parts: List[str] = []
        parts.append(f"COMPANY: {dna.company_name or 'Unknown'}")
        if dna.industry:
            parts.append(f"INDUSTRY: {dna.industry}")
        if dna.company_website:
            parts.append(f"WEBSITE: {dna.company_website}")
        if dna.company_size:
            parts.append(f"COMPANY SIZE: {dna.company_size}")

        tagline, highlights, _gaps = read_admin_brief_from_insights(dna.ai_insights)
        if tagline:
            parts.append(f"POSITIONING TAGLINE: {_clip(tagline, 400)}")
        if highlights:
            parts.append("KEY HIGHLIGHTS FROM DNA:\n" + "\n".join(f"- {h}" for h in highlights[:6]))

        desc = (dna.company_description or "").strip()
        if desc:
            parts.append(f"COMPANY DESCRIPTION:\n{_clip(desc, 2500)}")

        one_pager = (dna.company_one_pager or "").strip()
        if one_pager:
            parts.append(f"COMPANY ONE-PAGER:\n{_clip(one_pager, 4000)}")

        playbook = (dna.product_description or desc or "").strip()
        insights = dna.ai_insights if isinstance(dna.ai_insights, dict) else {}
        bundle = insights.get("team_onboarding_bundle")
        if isinstance(bundle, str) and bundle.strip() and len(bundle) > len(playbook):
            playbook = bundle.strip()
        if playbook and playbook != desc:
            parts.append(f"COMPANY PLAYBOOK / NARRATIVE:\n{_clip(playbook, 3500)}")

        if config and config.product_description:
            parts.append(f"PRODUCT / OFFER:\n{_clip(config.product_description, 2000)}")
        elif dna.product_description:
            parts.append(f"PRODUCT / OFFER:\n{_clip(dna.product_description, 2000)}")

        vps = dna.value_propositions if isinstance(dna.value_propositions, list) else []
        vps_clean = [str(x).strip() for x in vps if str(x).strip()]
        if vps_clean:
            parts.append("VALUE PROPOSITIONS:\n" + "\n".join(f"- {v}" for v in vps_clean[:8]))

        icp = _coerce_icp(dna.icp_profile)
        if icp.get("description") or dna.icp_description:
            parts.append(f"ICP: {_clip(icp.get('description') or dna.icp_description, 900)}")
        if icp.get("buyer_role"):
            parts.append(f"BUYER ROLE: {icp['buyer_role']}")
        pains = icp.get("pain_points") or []
        if isinstance(pains, list) and pains:
            parts.append(
                "ICP PAIN POINTS:\n" + "\n".join(f"- {str(p)}" for p in pains[:8] if str(p).strip())
            )

        if dna.sales_methodology:
            parts.append(f"SALES METHODOLOGY / HOW WE SELL:\n{_clip(dna.sales_methodology, 1200)}")

        sources = _coerce_source_files(dna.source_files)
        web_lines, doc_lines = _web_and_doc_sources(sources)
        if web_lines:
            parts.append("WEB SOURCES INGESTED:\n" + "\n".join(web_lines))
        if doc_lines:
            parts.append("UPLOADED DOCUMENTS:\n" + "\n".join(doc_lines))

        web_excerpt = _insights_web_excerpt(
            dna.ai_insights if isinstance(dna.ai_insights, dict) else None
        )
        if web_excerpt:
            parts.append(f"WEB / MARKET INTELLIGENCE:\n{web_excerpt[:3000]}")

        crm_block = format_crm_intelligence_block(dna, config)
        if crm_block:
            parts.append(crm_block)

        if dna.winning_patterns and dna.winning_patterns.strip():
            parts.append(f"WINNING PATTERNS / BUYER LANGUAGE:\n{_clip(dna.winning_patterns, 1500)}")

        objs = dna.objections_profile if isinstance(dna.objections_profile, list) else []
        obj_lines = [
            f"- {o.get('text')}"
            for o in objs[:8]
            if isinstance(o, dict) and str(o.get("text") or "").strip()
        ]
        if obj_lines:
            parts.append("KNOWN OBJECTIONS:\n" + "\n".join(obj_lines))

        comps = dna.competitors_profile if isinstance(dna.competitors_profile, list) else []
        comp_lines = [
            f"- {c.get('name')}: {c.get('positioning', '')}"
            for c in comps[:6]
            if isinstance(c, dict) and str(c.get("name") or "").strip()
        ]
        if comp_lines:
            parts.append("COMPETITORS:\n" + "\n".join(comp_lines))

        if dna.pricing_context:
            parts.append(f"PRICING CONTEXT: {_clip(dna.pricing_context, 600)}")

        ai_other = dict(dna.ai_insights) if isinstance(dna.ai_insights, dict) else {}
        ai_other.pop("crm_enrichment", None)
        ai_other.pop("admin_brief", None)
        if ai_other:
            blob = json.dumps(ai_other, ensure_ascii=False, default=str)
            if len(blob) > 4000:
                blob = blob[:4000] + "…"
            parts.append(f"ADDITIONAL AI INSIGHTS (reviews, social, enrichment):\n{blob}")

        body = "\n\n".join(parts)
        if len(body) > _MAX:
            body = body[:_MAX] + "\n[...context truncated for token limits...]"
        return body


def build_generation_context_from_wire(wire: CompanyDnaWire) -> str:
    """Prefer full DB context; fall back to wire fields when org lookup is unavailable."""
    try:
        return build_full_generation_context(wire.workspace_id)
    except Exception:
        pass
    svc = CompanyDnaSalesnestService()
    parts = [
        f"COMPANY: {wire.company_name}",
        f"INDUSTRY: {_clip(wire.industry, 200)}",
        f"PRODUCT: {_clip(wire.product_description, 1800)}",
    ]
    if wire.company_playbook:
        parts.append(f"PLAYBOOK:\n{_clip(wire.company_playbook, 2000)}")
    if wire.admin_tagline:
        parts.append(f"TAGLINE: {wire.admin_tagline}")
    if wire.admin_highlights:
        parts.append("HIGHLIGHTS:\n" + "\n".join(f"- {h}" for h in wire.admin_highlights[:6]))
    if wire.sales_methodology:
        parts.append(f"METHODOLOGY: {_clip(wire.sales_methodology, 800)}")
    vps = " | ".join((wire.value_propositions or [])[:6])
    if vps:
        parts.append(f"VALUE PROPS: {vps}")
    return "\n\n".join(parts)


def get_wire_for_org(organization_id: UUID) -> CompanyDnaWire:
    svc = CompanyDnaSalesnestService()
    return svc.get_or_create(organization_id)
