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
    ("company_setup", "market_niche"): "Suggest a specific market niche (one short phrase).",
    (
        "sales_team",
        "team_structure",
    ): "Suggest how the sales team is structured (roles, regions, segments).",
    ("sales_team", "geography"): "Suggest primary geography / markets served.",
    (
        "icp",
        "ideal_customer_profile",
    ): "Suggest an ideal customer profile (industry, size, geography).",
    (
        "icp",
        "primary_buyer_persona",
    ): "Suggest the primary buyer persona (title + what they care about).",
    ("icp", "primary_buyer_role"): "Suggest the primary buyer's role and seniority (one line).",
    (
        "icp",
        "primary_buyer_first_call_priorities",
    ): "Suggest what they care about on the first sales call.",
    (
        "icp",
        "secondary_personas",
    ): "Suggest who else is in the deal (e.g. owner, ops lead, spouse, office manager, procurement).",
    ("icp", "pain_points"): "Suggest 3–5 pain points that drive prospects to buy.",
    (
        "icp",
        "common_objections",
    ): "Suggest 3–5 objection | rebuttal pairs (objection on the left, how you handle it on the right).",
    ("icp", "trigger_events"): "Suggest trigger events that make prospects buy now.",
    ("products", "one_line_pitch"): "Suggest a one-line pitch in plain English.",
    (
        "products",
        "core_product_service",
    ): "Suggest a core offer: one-line pitch plus a short paragraph on what they deliver and who benefits.",
    ("products", "key_features_or_differentiators"): "Suggest 3–5 bullet differentiators.",
    (
        "products",
        "deal_economics",
    ): "Suggest deal economics in 2–4 lines: pricing model, typical deal size range, and sales cycle length.",
    (
        "products",
        "pricing_model",
    ): "Suggest how this company prices (subscription, usage, enterprise, reimbursement, etc.).",
    (
        "products",
        "top_competitors",
    ): "Suggest top competitor names including in-house build or status quo.",
    (
        "sales_process",
        "sales_motion",
    ): "Suggest how this company sells (outbound, inbound, enterprise, etc.).",
    ("sales_process", "acv_deal_size"): "Suggest typical ACV or deal size range.",
    ("sales_process", "sales_cycle_length"): "Suggest typical sales cycle length.",
    (
        "sales_process",
        "scripts_and_closing",
    ): "Suggest preferred scripts, talk tracks, or closing techniques.",
    (
        "training",
        "top_performer_description",
    ): "Suggest what a best or ideal rep does differently (behaviors, habits, outcomes).",
    (
        "training",
        "key_metrics",
    ): "Suggest KPIs — revenue, retention, CSAT/NPS, completion rates, billable hours, referrals, etc.",
    ("training", "new_hire_failure_reasons"): "Suggest why new hires fail or ramp slowly.",
    (
        "communication",
        "core_values",
    ): "Suggest 3–5 core company values as a bullet list (used for coaching tone and brand-safety).",
    (
        "communication",
        "day_one_pride",
    ): "Suggest what leaders tell every new hire in week one — pride and culture, not the values list.",
    (
        "communication",
        "off_limits_topics",
    ): "Suggest off-limits rules as one line each (claims, competitors, phrases to avoid on calls).",
}


def _context_blob(context: dict[str, Any]) -> str:
    """Compact JSON context for the model (trim large strings)."""
    out: dict[str, Any] = {}
    for k, v in context.items():
        if v is None:
            continue
        if isinstance(v, str):
            s = v.strip()
            if s:
                out[k] = s[:4000]
        elif isinstance(v, (dict, list)):
            try:
                raw = json.dumps(v, default=str)
                out[k] = raw[:6000] if len(raw) > 6000 else v
            except (TypeError, ValueError):
                out[k] = str(v)[:2000]
        else:
            out[k] = v
    return json.dumps(out, indent=0, default=str)[:12000]


def _heuristic_suggestions(step_key: str, question_key: str, context: dict[str, Any]) -> list[str]:
    """Deterministic fallbacks when OpenAI is unavailable."""
    enrich = context.get("enrichment") or {}
    ai = enrich.get("ai_analysis") if isinstance(enrich, dict) else {}
    if not isinstance(ai, dict):
        ai = {}

    if question_key == "ideal_customer_profile" and ai.get("icp_description"):
        return [str(ai["icp_description"])[:500]]
    if question_key in ("one_line_pitch", "core_product_service") and ai.get(
        "core_value_proposition"
    ):
        return [str(ai["core_value_proposition"])[:400]]
    if question_key == "common_objections" and ai.get("common_objections"):
        obs = ai["common_objections"]
        if isinstance(obs, list) and obs:
            return [str(x)[:200] for x in obs[:4]]
    if question_key == "top_competitors" and ai.get("competitors"):
        comp = ai["competitors"]
        if isinstance(comp, list) and comp:
            return [str(x)[:120] for x in comp[:4]]

    identity = context.get("company_identity") or {}
    if isinstance(identity, dict):
        if question_key == "market_niche" and identity.get("industry_subvertical"):
            return [str(identity["industry_subvertical"])[:300]]
        if question_key == "geography" and identity.get("geography_markets"):
            return [str(identity["geography_markets"])[:300]]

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
        (step_key, question_key), "Suggest concise answer options."
    )
    ctx = _context_blob(context)

    if not settings.OPENAI_API_KEY:
        fallback = _heuristic_suggestions(step_key, question_key, context)
        return {
            "suggestions": fallback[:4] if fallback else [],
            "hint": "Add your own answer below, or upload a document.",
        }

    system = (
        "You help sales leaders complete onboarding questionnaires. "
        "Return only valid JSON. Suggestions must be specific to the company context provided — "
        "no generic filler. Each suggestion should be a complete answer the user can select as-is."
    )
    user = f"""Step: {step_key}
Question field: {question_key}
Task: {prompt_extra}

Company context (prior answers, website analysis, documents):
{ctx}

Return JSON:
{{
  "suggestions": ["answer option 1", "answer option 2", "answer option 3"],
  "hint": "optional one-line tip for the user"
}}
Provide 2–4 distinct suggestions when possible. Keep each under 400 characters."""

    try:
        parsed = await openai_chat_json(system, user)
        raw = parsed.get("suggestions") or []
        suggestions = [str(s).strip() for s in raw if str(s).strip()][:4]
        hint = parsed.get("hint")
        hint_s = str(hint).strip() if hint else None
        if not suggestions:
            suggestions = _heuristic_suggestions(step_key, question_key, context)[:4]
        return {"suggestions": suggestions, "hint": hint_s}
    except Exception:
        logger.exception(
            "onboarding step-suggestions OpenAI failed step=%s q=%s", step_key, question_key
        )
        fallback = _heuristic_suggestions(step_key, question_key, context)
        return {
            "suggestions": fallback[:4],
            "hint": "AI suggestions unavailable — type your answer or attach a document.",
        }
