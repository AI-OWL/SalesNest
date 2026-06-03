"""
AI answer suggestions for team onboarding — uses cumulative context (prior answers + enrichment).
"""

from __future__ import annotations

import json
import logging
from typing import Any

from app.config import settings
from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)

# Maps frontend step_key + question_key to coaching prompts
_QUESTION_PROMPTS: dict[tuple[str, str], str] = {
    ("company_setup", "organization_name"): (
        "Suggest the company's legal or brand name (one short phrase, max 80 chars). "
        "Use the website title, logo text, or about page — not a tagline."
    ),
    ("company_setup", "organization_name_detail"): (
        "Write 2–4 sentences of extra context about the company name/brand: legal entity vs DBA, "
        "product brands, regions served, or naming caveats. Ground in scraped sources."
    ),
    ("company_setup", "industry_description"): (
        "Write 1–2 sentences describing the company's industry niche in the user's own words — "
        "specific segment, buyer type, and geography. Use even when a broad category applies."
    ),
    ("company_setup", "market_niche"): (
        "Suggest a specific market niche in 2–3 complete sentences: who they sell to, what problem they solve, "
        "company size band, and segment. Be concrete — never generic advice."
    ),
    ("company_setup", "industry_detail"): (
        "Write a detailed paragraph (4–6 sentences) clarifying their industry segment: sub-vertical, "
        "typical buyer types, geography, and what makes their niche distinct vs adjacent industries."
    ),
    ("company_setup", "market_niche_detail"): (
        "Write a detailed paragraph expanding their market niche: ICP size bands, buyer titles, use cases, "
        "regions, and competitive positioning. Include examples from their site if available."
    ),
    (
        "sales_team",
        "team_structure",
    ): (
        "Suggest how the sales team is structured in 3–5 sentences: roles (SDR/AE/CSM), regions, "
        "segments, reporting lines, and any channel/partner motion."
    ),
    ("sales_team", "geography"): (
        "Suggest primary geography / markets served in 2–4 sentences: countries, regions, "
        "remote vs local, and any expansion plans implied by their site."
    ),
    (
        "icp",
        "ideal_customer_profile",
    ): (
        "Suggest an ideal customer profile in 4–6 sentences: industry, company size, geography, "
        "tech stack, buying triggers, and why they buy."
    ),
    (
        "icp",
        "primary_buyer_persona",
    ): "Suggest the primary buyer persona in 2–3 sentences (title + what they care about).",
    ("icp", "primary_buyer_role"): (
        "Suggest the primary buyer's role and seniority in 1–2 sentences (title, department, budget authority)."
    ),
    (
        "icp",
        "primary_buyer_first_call_priorities",
    ): (
        "Suggest what the primary buyer cares about on the first sales call — 3–5 bullet points "
        "or 2–3 sentences grounded in their product."
    ),
    (
        "icp",
        "secondary_personas",
    ): (
        "Suggest who else is in the deal in 2–4 sentences (e.g. owner, ops lead, IT, procurement, "
        "spouse, office manager) with their concerns."
    ),
    ("icp", "pain_points"): (
        "Suggest 4–6 specific pain points that drive prospects to buy — one per line, "
        "grounded in their product and ICP."
    ),
    (
        "icp",
        "common_objections",
    ): (
        "Suggest 4–6 objection | rebuttal pairs (objection on the left, how you handle it on the right). "
        "Use realistic objections for this company's market."
    ),
    ("icp", "trigger_events"): (
        "Suggest 4–6 trigger events that make prospects buy now — one per line, specific to this company."
    ),
    ("products", "one_line_pitch"): "Suggest a one-line pitch in plain English (max 200 chars).",
    (
        "products",
        "core_product_service",
    ): (
        "Suggest a core offer in 4–6 sentences: one-line pitch plus what they deliver, "
        "who benefits, and primary use cases."
    ),
    ("products", "key_features_or_differentiators"): (
        "Suggest 4–6 bullet differentiators — one per line, specific to this company vs alternatives."
    ),
    (
        "products",
        "deal_economics",
    ): (
        "Suggest deal economics in 3–5 sentences: pricing model, typical deal size range, "
        "sales cycle length, and expansion/renewal motion if inferable."
    ),
    (
        "products",
        "pricing_model",
    ): "Suggest how this company prices in 1–2 sentences (subscription, usage, enterprise, etc.).",
    (
        "products",
        "top_competitors",
    ): ("Suggest top 4–6 competitor names including in-house build or status quo — one per line."),
    (
        "sales_process",
        "sales_motion",
    ): "Suggest how this company sells in 2–4 sentences (outbound, inbound, enterprise, PLG, etc.).",
    ("sales_process", "acv_deal_size"): "Suggest typical ACV or deal size range in 1–2 sentences.",
    ("sales_process", "sales_cycle_length"): "Suggest typical sales cycle length in 1–2 sentences.",
    (
        "sales_process",
        "scripts_and_closing",
    ): (
        "Suggest preferred scripts, talk tracks, or closing techniques in 4–6 sentences "
        "appropriate for this company's sales motion."
    ),
    (
        "training",
        "top_performer_description",
    ): (
        "Suggest what a best or ideal rep does differently in 4–6 sentences: daily behaviors, "
        "habits, and outcomes that define top performance for this company."
    ),
    (
        "training",
        "key_metrics",
    ): (
        "Suggest KPIs in 3–5 lines — revenue, retention, CSAT/NPS, completion rates, "
        "billable hours, referrals, etc. — relevant to this business."
    ),
    ("training", "new_hire_failure_reasons"): (
        "Suggest 3–5 reasons new hires fail or ramp slowly for this company — one per line, honest and specific."
    ),
    (
        "communication",
        "core_values",
    ): (
        "Suggest 4–6 core company values as a bullet list (one per line) — real values inferred from "
        "their site/culture, not generic PR."
    ),
    (
        "communication",
        "day_one_pride",
    ): (
        "Suggest what leaders tell every new hire in week one in 3–5 sentences — pride and culture, "
        "not the values list repeated."
    ),
    (
        "communication",
        "off_limits_topics",
    ): (
        "Suggest 4–6 off-limits rules as one line each (claims, competitors, phrases to avoid on calls) "
        "appropriate for this industry."
    ),
}

_BLOCK_LABELS: dict[str, str] = {
    "company_identity": "Company identity (prior answers)",
    "enrichment": "Source analysis (website, docs, AI profile)",
    "sales_team_block": "Sales team (prior answers)",
    "what_you_sell_block": "Products & services (prior answers)",
    "icp_block": "Ideal customer profile (prior answers)",
    "sales_process_block": "Sales process (prior answers)",
    "great_looks_block": "Training / top performers (prior answers)",
    "culture_block": "Culture & communication (prior answers)",
}


def _context_blob(context: dict[str, Any]) -> str:
    """Structured context for the model — prior answers + enrichment chunks."""
    sections: list[str] = []

    for key, label in _BLOCK_LABELS.items():
        v = context.get(key)
        if v is None:
            continue
        if key == "enrichment" and isinstance(v, dict):
            slim = _enrichment_for_suggestions(v)
            if slim:
                sections.append(f"## {label}\n{json.dumps(slim, indent=0, default=str)[:20000]}")
            continue
        if isinstance(v, str):
            s = v.strip()
            if s:
                sections.append(f"## {label}\n{s[:5000]}")
        elif isinstance(v, (dict, list)):
            try:
                raw = json.dumps(v, indent=0, default=str)
                sections.append(f"## {label}\n{raw[:8000]}")
            except (TypeError, ValueError):
                sections.append(f"## {label}\n{str(v)[:3000]}")

    return "\n\n".join(sections)[:24000]


def _enrichment_for_suggestions(enrichment: dict[str, Any]) -> dict[str, Any]:
    """Keep AI analysis plus readable source chunks for step suggestions."""
    slim: dict[str, Any] = {}
    ai = enrichment.get("ai_analysis")
    if isinstance(ai, dict):
        slim["ai_analysis"] = ai

    docs = enrichment.get("document_excerpts")
    if isinstance(docs, list) and docs:
        slim["document_excerpts"] = [
            {
                "filename": str(d.get("filename") or "document"),
                "excerpt": str(d.get("excerpt") or "")[:6000],
            }
            for d in docs[:10]
            if isinstance(d, dict)
        ]

    urls = enrichment.get("scraped_url_excerpts")
    if isinstance(urls, list) and urls:
        slim["scraped_url_excerpts"] = [
            {
                "url": str(u.get("url") or ""),
                "excerpt": str(u.get("excerpt") or "")[:6000],
                "is_primary": bool(u.get("is_primary")),
            }
            for u in urls[:10]
            if isinstance(u, dict)
        ]

    for key in (
        "merged_context_notes",
        "merged_pitch_for_store",
        "sources_analyzed",
        "linked_urls",
    ):
        val = enrichment.get(key)
        if val is not None and val != "":
            slim[key] = val if not isinstance(val, str) else val[:6000]

    return slim


def _heuristic_suggestions(step_key: str, question_key: str, context: dict[str, Any]) -> list[str]:
    """Deterministic fallbacks when OpenAI is unavailable."""
    enrich = context.get("enrichment") or {}
    ai = enrich.get("ai_analysis") if isinstance(enrich, dict) else {}
    if not isinstance(ai, dict):
        ai = {}

    if question_key == "ideal_customer_profile" and ai.get("icp_description"):
        return [str(ai["icp_description"])[:800]]
    if question_key == "organization_name" and ai.get("company_description"):
        desc = str(ai["company_description"]).strip()
        if desc:
            first = desc.split(".")[0].split("—")[0].strip()
            if first:
                return [first[:120]]
    if question_key == "market_niche" and ai.get("icp_description"):
        return [str(ai["icp_description"])[:800]]
    if question_key == "industry_description":
        parts = [str(ai.get("industry") or "").strip()]
        if ai.get("company_description"):
            parts.append(str(ai["company_description"]).split(".")[0].strip())
        joined = " — ".join(p for p in parts if p)
        if joined:
            return [joined[:400]]
    if question_key == "industry_detail":
        parts = [
            ai.get("industry"),
            ai.get("company_description"),
            ai.get("analyst_snapshot"),
            ai.get("icp_description"),
            ai.get("market_signals"),
        ]
        text = "\n\n".join(str(p).strip() for p in parts if p)
        if text:
            return [text[:1200]]
    if question_key in ("one_line_pitch", "core_product_service") and ai.get(
        "core_value_proposition"
    ):
        return [str(ai["core_value_proposition"])[:600]]
    if question_key == "key_features_or_differentiators" and ai.get("analyst_snapshot"):
        return [str(ai["analyst_snapshot"])[:600]]
    if question_key == "common_objections" and ai.get("common_objections"):
        obs = ai["common_objections"]
        if isinstance(obs, list) and obs:
            return [str(x)[:300] for x in obs[:6]]
    if question_key == "top_competitors" and ai.get("competitors"):
        comp = ai["competitors"]
        if isinstance(comp, list) and comp:
            return [str(x)[:120] for x in comp[:6]]
    if question_key == "pain_points" and ai.get("gaps_and_risks"):
        return [str(ai["gaps_and_risks"])[:600]]
    if question_key == "scripts_and_closing" and ai.get("sales_methodology"):
        return [str(ai["sales_methodology"])[:600]]
    if question_key == "core_values" and ai.get("org_culture_ethics"):
        return [str(ai["org_culture_ethics"])[:600]]
    if question_key.endswith("_detail") and ai.get("analyst_snapshot"):
        return [str(ai["analyst_snapshot"])[:600]]

    identity = context.get("company_identity") or {}
    if isinstance(identity, dict):
        if question_key == "market_niche" and identity.get("industry_subvertical"):
            return [str(identity["industry_subvertical"])[:500]]
        if question_key == "geography" and identity.get("geography_markets"):
            return [str(identity["geography_markets"])[:400]]

    return []


async def build_step_suggestions(
    step_key: str,
    question_key: str,
    context: dict[str, Any],
) -> dict[str, Any]:
    """
    Return { suggestions: list[str], hint: str | null }.
    """
    prompt_extra = _QUESTION_PROMPTS.get(
        (step_key, question_key), "Suggest a detailed, company-specific answer (2–5 sentences)."
    )
    ctx = _context_blob(context)

    if not settings.OPENAI_API_KEY:
        fallback = _heuristic_suggestions(step_key, question_key, context)
        return {
            "suggestions": fallback[:3] if fallback else [],
            "hint": "You can edit any pre-filled answer below.",
        }

    system = (
        "You help sales leaders complete onboarding questionnaires. "
        "Return only valid JSON. "
        "CRITICAL: suggestions must be complete, company-specific answers the user can keep as-is — "
        "ground every suggestion in scraped_url_excerpts, document_excerpts, and ai_analysis. "
        "Never return generic coaching (e.g. 'choose a niche', 'add your own answer'). "
        "The 'hint' field is ONLY a brief UI reminder that the user may edit (max 80 chars) — "
        "never put the actual answer in hint."
    )
    user = f"""Step: {step_key}
Question field: {question_key}
Task: {prompt_extra}

Company context (prior answers + scraped websites + uploaded documents + AI analysis):
{ctx}

Use scraped_url_excerpts and document_excerpts when present — quote specific details from that text.
Build on prior answers in company_identity and other *_block sections when present.
Return JSON:
{{
  "suggestions": ["most complete answer first", "alternate phrasing optional"],
  "hint": "Brief edit reminder only — not an answer"
}}
Provide 1–3 suggestions. First suggestion should be the most complete (up to 600 chars for short fields, up to 1200 for detail/extra fields)."""

    try:
        parsed = await openai_chat_json(system, user)
        raw = parsed.get("suggestions") or []
        suggestions = [str(s).strip() for s in raw if str(s).strip()][:3]
        hint = parsed.get("hint")
        hint_s = str(hint).strip()[:80] if hint else None
        if not suggestions:
            suggestions = _heuristic_suggestions(step_key, question_key, context)[:3]
        return {"suggestions": suggestions, "hint": hint_s}
    except Exception:
        logger.exception(
            "onboarding step-suggestions OpenAI failed step=%s q=%s", step_key, question_key
        )
        fallback = _heuristic_suggestions(step_key, question_key, context)
        return {
            "suggestions": fallback[:3],
            "hint": "You can edit any pre-filled answer below.",
        }
