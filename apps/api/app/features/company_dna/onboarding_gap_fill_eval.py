"""LLM evaluation of onboarding gap-fill content for course-generation readiness."""

from __future__ import annotations

import logging
from typing import List

from app.features.company_dna.profile_strength import compute_profile_strength_gaps
from app.features.company_dna.schemas import (
    CompanyDnaWire,
    OnboardingGapFillEvalResponse,
)
from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)

_FIELD_TO_DIMENSION = {
    "company_name": "product",
    "industry": "product",
    "market_niche": "product",
    "product_description": "product",
    "key_features": "product",
    "pricing_context": "pricing",
    "icp_description": "icp",
    "buyer_role": "icp",
    "pain_points": "icp",
    "objections": "objections",
    "competitors": "competitors",
    "sales_motion": "product",
    "scripts_closing": "product",
    "top_performer": "product",
    "core_values": "product",
    "additional_notes": "product",
}

_SYSTEM = """You assess Company DNA readiness for generating new-hire SALES TRAINING courses in SalesNest.

Courses need usable, specific content — not filler. Reps practice voice drills, objection handling, and product talk-tracks grounded in real company context.

Given CURRENT_DNA, PROFILE_GAPS, and NEW_CONTENT the user submitted for one gap field:

1) overall_course_readiness_pct (0-100): holistic readiness to generate high-quality course modules today.
2) field_adequately_filled (bool): is NEW_CONTENT sufficient for THIS field to support course drills?
3) contribution_points (0-12): quality-weighted points this submission adds to overall readiness (NOT word count).
   - Vague or generic: 1-3
   - Usable specifics reps can practice: 4-7
   - Rich talk-tracks, examples, or structured objections/competitors: 8-12
4) still_missing_for_courses: 3-6 specific items still blocking strong course generation (plain English).
5) brief_note: one encouraging sentence about what they added (max 120 chars).

Rules:
- Judge substance and training usefulness, not length.
- A precise short answer beats a long vague paragraph.
- overall_course_readiness_pct must reflect the FULL profile after mentally merging NEW_CONTENT.
- still_missing_for_courses should prioritize gaps that block new-hire onboarding courses.

Return STRICT JSON only."""


def _clip(s: str | None, n: int) -> str:
    t = (s or "").strip()
    return t if len(t) <= n else t[: n - 1] + "…"


def _dna_summary(wire: CompanyDnaWire) -> str:
    icp = wire.icp
    lines = [
        f"Company: {wire.company_name or '—'}",
        f"Industry: {wire.industry or '—'}",
        f"Product: {_clip(wire.product_description, 800) or '—'}",
        f"Value props: {', '.join((wire.value_propositions or [])[:5]) or '—'}",
        f"ICP: {_clip(icp.description if icp else '', 500) or '—'}",
        f"Buyer role: {(icp.buyer_role if icp else '') or '—'}",
        f"Pain points: {', '.join((icp.pain_points if icp else [])[:5]) or '—'}",
        f"Objections ({len(wire.objections or [])}): "
        + ", ".join(_clip(o.text, 80) for o in (wire.objections or [])[:4])
        or "—",
        f"Competitors ({len(wire.competitors or [])}): "
        + ", ".join(c.name for c in (wire.competitors or [])[:4])
        or "—",
        f"Pricing: {_clip(wire.pricing_context, 400) or '—'}",
        f"Health overall: {wire.health_scores.overall}%",
    ]
    return "\n".join(lines)


def _fallback_eval(
    wire: CompanyDnaWire,
    previous_pct: int,
    submitted_content: str,
) -> OnboardingGapFillEvalResponse:
    gaps = compute_profile_strength_gaps(wire)
    overall = max(previous_pct, gaps.overall)
    content_len = len(submitted_content.strip())
    contrib = 3 if content_len >= 80 else 2 if content_len >= 20 else 1
    still = [m for g in gaps.gaps[:3] for m in g.missing[:2]][:5]
    return OnboardingGapFillEvalResponse(
        overall_pct=min(100, max(overall, previous_pct + contrib)),
        field_resolved=content_len >= 80,
        contribution_points=contrib,
        still_missing_for_courses=still,
        brief_note="Saved — we'll use this in your training courses.",
    )


async def evaluate_onboarding_gap_fill(
    wire: CompanyDnaWire,
    *,
    field_id: str,
    field_label: str,
    submitted_content: str,
    previous_pct: int,
) -> OnboardingGapFillEvalResponse:
    gaps = compute_profile_strength_gaps(wire)
    focus_dim = _FIELD_TO_DIMENSION.get(field_id, "product")
    gap_lines = [
        f"- {g.label} ({g.score}%): " + "; ".join(g.missing[:3]) for g in gaps.gaps[:6]
    ]

    user_blob = f"""CURRENT_DNA:
{_dna_summary(wire)}

PROFILE_GAPS (weakest first):
{chr(10).join(gap_lines) if gap_lines else "(none listed)"}

GAP_FIELD_ID: {field_id}
GAP_FIELD_LABEL: {field_label}
FOCUS_DIMENSION: {focus_dim}
CURRENT_DISPLAY_PCT: {previous_pct}
RULE_HEALTH_SCORE: {wire.health_scores.overall}

NEW_CONTENT_SUBMITTED:
{submitted_content.strip()[:12000] or "(empty)"}"""

    try:
        raw = await openai_chat_json(
            system=_SYSTEM,
            user=user_blob,
            temperature=0.25,
            timeout=35.0,
        )
    except Exception:
        logger.warning("onboarding_gap_fill_eval_llm_failed", exc_info=True)
        return _fallback_eval(wire, previous_pct, submitted_content)

    if not isinstance(raw, dict):
        return _fallback_eval(wire, previous_pct, submitted_content)

    try:
        overall = int(raw.get("overall_course_readiness_pct", gaps.overall))
        contrib = int(raw.get("contribution_points", 0))
        still: List[str] = []
        raw_still = raw.get("still_missing_for_courses")
        if isinstance(raw_still, list):
            still = [str(x).strip() for x in raw_still if str(x).strip()][:6]

        overall = max(0, min(100, overall))
        contrib = max(0, min(12, contrib))
        # Never drop below previous display or rule-based health score.
        floor = max(previous_pct, int(wire.health_scores.overall or 0))
        merged = max(overall, floor, min(100, previous_pct + contrib))

        return OnboardingGapFillEvalResponse(
            overall_pct=merged,
            field_resolved=bool(raw.get("field_adequately_filled")),
            contribution_points=contrib,
            still_missing_for_courses=still,
            brief_note=str(raw.get("brief_note") or "")[:200],
        )
    except (TypeError, ValueError):
        logger.warning("onboarding_gap_fill_eval_parse_failed", exc_info=True)
        return _fallback_eval(wire, previous_pct, submitted_content)
