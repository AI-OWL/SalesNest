"""
Field registry — the schema that drives retrieval and extraction.

Each onboarding answer field maps to:
  - a retrieval *query* (what to search the document corpus for),
  - a *group* (fields extracted together in one batched LLM call),
  - a *kind* (text | short | list) that shapes the expected output,
  - an *autofill policy threshold* (min confidence to auto-apply vs merely suggest).

Field keys mirror the (step_key, question_key) pairs used by
``app.features.onboarding.step_suggestions`` so the frontend can apply values directly.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Literal

FieldKind = Literal["text", "short", "list"]
# Drives the staleness window in freshness_check.STALENESS_THRESHOLDS_DAYS.
# "general" has no dedicated window and uses the default.
FreshnessTopic = Literal[
    "pricing",
    "objections",
    "competitors",
    "sales_process",
    "team_and_training",
    "company",
    "general",
]

_GROUP_FRESHNESS_TOPIC: Dict[str, FreshnessTopic] = {
    "company": "company",
    "sales_team": "team_and_training",
    "icp": "general",
    "products": "general",
    "sales_process": "sales_process",
    "training": "team_and_training",
    "communication": "team_and_training",
}

# Fields whose facts drift faster than the rest of their group.
_FIELD_FRESHNESS_TOPIC: Dict[str, FreshnessTopic] = {
    "products.deal_economics": "pricing",
    "products.pricing_model": "pricing",
    "sales_process.acv_deal_size": "pricing",
    "icp.common_objections": "objections",
    "products.top_competitors": "competitors",
}


@dataclass(frozen=True)
class FieldSpec:
    key: str  # canonical "step_key.question_key"
    step_key: str
    question_key: str
    group: str
    query: str
    kind: FieldKind = "text"
    # Min confidence (0..1) for the value to be auto-applied silently; below this it is
    # surfaced as a suggestion. Sensitive fields use a higher bar.
    auto_apply_threshold: float = 0.78


def _f(
    step: str, q: str, group: str, query: str, kind: FieldKind = "text", thr: float = 0.78
) -> FieldSpec:
    return FieldSpec(
        key=f"{step}.{q}",
        step_key=step,
        question_key=q,
        group=group,
        query=query,
        kind=kind,
        auto_apply_threshold=thr,
    )


# Order within a group is preserved in the prompt for stable extraction.
FIELD_SPECS: List[FieldSpec] = [
    # --- company ---
    _f(
        "company_setup",
        "organization_name",
        "company",
        "company legal name, brand name, registered entity, who we are",
        "short",
        thr=0.85,
    ),
    _f(
        "company_setup",
        "organization_name_detail",
        "company",
        "legal entity vs DBA, product brands, parent company, regions served, naming notes",
    ),
    _f(
        "company_setup",
        "industry_description",
        "company",
        "industry, sector, vertical, market category the company operates in",
        "short",
    ),
    _f(
        "company_setup",
        "market_niche",
        "company",
        "specific market niche, target segment, problem solved, who we sell to",
    ),
    _f(
        "company_setup",
        "industry_detail",
        "company",
        "detailed industry segment, sub-vertical, buyer types, geography, what makes the niche distinct",
    ),
    _f(
        "company_setup",
        "market_niche_detail",
        "company",
        "ICP size bands, buyer titles, use cases, regions, competitive positioning of the niche",
    ),
    # --- sales_team ---
    _f(
        "sales_team",
        "team_structure",
        "sales_team",
        "sales team structure, roles SDR AE CSM, regions, segments, reporting lines, channel partners",
    ),
    _f(
        "sales_team",
        "geography",
        "sales_team",
        "primary geography, markets served, countries, regions, territories, expansion plans",
    ),
    # --- icp ---
    _f(
        "icp",
        "ideal_customer_profile",
        "icp",
        "ideal customer profile, target accounts, company size, industry, geography, buying triggers, why they buy",
    ),
    _f(
        "icp",
        "primary_buyer_persona",
        "icp",
        "primary buyer persona, decision maker title, what they care about, goals and pains",
    ),
    _f(
        "icp",
        "primary_buyer_role",
        "icp",
        "primary buyer role, seniority, department, budget authority",
        "short",
    ),
    _f(
        "icp",
        "primary_buyer_first_call_priorities",
        "icp",
        "what the buyer cares about on the first sales call, priorities, evaluation criteria",
    ),
    _f(
        "icp",
        "secondary_personas",
        "icp",
        "other people in the deal, influencers, owner, ops lead, IT, procurement, their concerns",
    ),
    _f(
        "icp",
        "pain_points",
        "icp",
        "customer pain points, problems, challenges that drive prospects to buy",
        "list",
    ),
    _f(
        "icp",
        "common_objections",
        "icp",
        "common sales objections and rebuttals, objection/response table, concerns prospects raise, "
        "how we handle them, nested heading Common objections",
        "list",
    ),
    _f(
        "icp",
        "trigger_events",
        "icp",
        "trigger events that make prospects buy now, buying signals, catalysts",
        "list",
    ),
    # --- products ---
    _f(
        "products",
        "one_line_pitch",
        "products",
        "one line pitch, elevator pitch, tagline, what we do in one sentence",
        "short",
    ),
    _f(
        "products",
        "core_product_service",
        "products",
        "core product or service, what we deliver, who benefits, primary use cases",
    ),
    _f(
        "products",
        "key_features_or_differentiators",
        "products",
        "key features, differentiators, what sets us apart from alternatives, unique value",
        "list",
    ),
    _f(
        "products",
        "deal_economics",
        "products",
        "pricing model, typical deal size, ACV, contract value, sales cycle length, expansion and renewal, "
        "Pricing & deal economics subsection",
    ),
    _f(
        "products",
        "pricing_model",
        "products",
        "pricing model, subscription, usage based, per seat, enterprise, how we charge",
        "short",
    ),
    _f(
        "products",
        "top_competitors",
        "products",
        "top competitors, alternatives, status quo, in-house build, competing vendors, "
        "competitive set listed under More or appendix",
        "list",
    ),
    # --- sales_process ---
    _f(
        "sales_process",
        "sales_motion",
        "sales_process",
        "sales motion, how we sell, outbound inbound, enterprise, PLG, channel, deal flow, "
        "go-to-market motion even if nested under More",
    ),
    _f(
        "sales_process",
        "acv_deal_size",
        "sales_process",
        "average contract value, typical deal size range, revenue per customer",
        "short",
    ),
    _f(
        "sales_process",
        "sales_cycle_length",
        "sales_process",
        "sales cycle length, time to close, deal velocity, stages duration",
        "short",
    ),
    _f(
        "sales_process",
        "scripts_and_closing",
        "sales_process",
        "sales scripts and closing, talk tracks, closing techniques, discovery questions, "
        "methodology, how reps open and close",
    ),
    # --- training (great_looks) ---
    _f(
        "training",
        "top_performer_description",
        "training",
        "top performer profile, what top performers do differently, best rep behaviors, "
        "habits, winning patterns",
    ),
    _f(
        "training",
        "key_metrics",
        "training",
        "key performance metrics, KPIs, quota, retention, NPS, conversion, completion rates",
        "list",
    ),
    _f(
        "training",
        "new_hire_failure_reasons",
        "training",
        "why new hires fail or ramp slowly, common mistakes, onboarding gaps",
        "list",
    ),
    # --- communication (culture) ---
    _f(
        "communication",
        "core_values",
        "communication",
        "core values, company core values, principles, what we stand for, culture",
        "list",
    ),
    _f(
        "communication",
        "day_one_pride",
        "communication",
        "what leaders tell new hires in week one, company pride, mission, culture story",
    ),
    _f(
        "communication",
        "off_limits_topics",
        "communication",
        "off limits topics, compliance boundaries, claims to avoid, phrases not to use, prohibited tactics",
        "list",
    ),
    _f(
        "company_setup",
        "additional_notes",
        "company",
        "additional notes, anything else, extra context, closing notes, constraints the team should know",
    ),
]

FIELD_BY_KEY: Dict[str, FieldSpec] = {spec.key: spec for spec in FIELD_SPECS}


def freshness_topic(field_key: str) -> FreshnessTopic:
    explicit = _FIELD_FRESHNESS_TOPIC.get(field_key)
    if explicit:
        return explicit
    spec = FIELD_BY_KEY.get(field_key)
    if spec is None:
        return "general"
    return _GROUP_FRESHNESS_TOPIC.get(spec.group, "general")


_FIELD_LABELS: Dict[str, str] = {
    "company_setup.organization_name": "Company name",
    "company_setup.industry_description": "Industry",
    "company_setup.market_niche": "Market niche",
    "icp.ideal_customer_profile": "Ideal customer",
    "icp.primary_buyer_persona": "Primary buyer",
    "icp.primary_buyer_role": "Buyer role",
    "products.one_line_pitch": "One-line pitch",
    "products.core_product_service": "Product or service",
    "products.deal_economics": "Deal economics",
    "products.pricing_model": "Pricing",
    "sales_process.sales_motion": "Sales motion",
    "sales_process.acv_deal_size": "Average deal size",
    "sales_process.sales_cycle_length": "Sales cycle length",
    "sales_process.scripts_and_closing": "Scripts and closing",
    "training.top_performer_description": "Top performer",
    "communication.day_one_pride": "Day-one pride",
    "company_setup.additional_notes": "Additional notes",
    "communication.core_values": "Core values",
}


def field_label(field_key: str) -> str:
    explicit = _FIELD_LABELS.get(field_key)
    if explicit:
        return explicit
    tail = field_key.rsplit(".", 1)[-1]
    return tail.replace("_", " ").strip().capitalize() or field_key


def groups() -> Dict[str, List[FieldSpec]]:
    """Return field specs grouped by their batched-extraction group, order preserved."""
    out: Dict[str, List[FieldSpec]] = {}
    for spec in FIELD_SPECS:
        out.setdefault(spec.group, []).append(spec)
    return out


def group_order() -> List[str]:
    seen: List[str] = []
    for spec in FIELD_SPECS:
        if spec.group not in seen:
            seen.append(spec.group)
    return seen
