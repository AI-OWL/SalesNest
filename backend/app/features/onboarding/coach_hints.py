"""
Lightweight onboarding coach copy — deterministic heuristics plus optional OpenAI enrichment.
Used by the unified onboarding UI to surface "AI insights" without blocking the flow.

Also powers the home dashboard AI coach nudge:
  - Receives weak_module + average_score + total_sessions
  - Returns disc_type, difficulty, reason as a structured scenario_suggestion block
  - No extra endpoint needed — just pass path='individual' with the extended payload

Copy is industry-locked to match Training Hub / Hatch / playground scenario scoping after signup.
"""

from __future__ import annotations

import json
import logging
from typing import Any, Literal

import httpx

from app.config import settings
from app.features.user.industry_resolution import VALID_INDUSTRY_IDS

logger = logging.getLogger(__name__)

# ─── DISC TYPES ────────────────────────────────────────────────────────────────

DiscType = Literal["driver", "influencer", "steady", "conscientious"]
DifficultyLevel = Literal["beginner", "intermediate", "advanced"]

DISC_META: dict[str, dict[str, str]] = {
    "driver": {
        "label": "Driver",
        "tagline": "Direct · Impatient · Results-first",
        "traits": "Challenges you hard, wants ROI fast, hates fluff",
    },
    "influencer": {
        "label": "Influencer",
        "tagline": "Enthusiastic · Social · Big-picture",
        "traits": "Loves ideas, goes off-script, needs to feel excited",
    },
    "steady": {
        "label": "Steady",
        "tagline": "Patient · Loyal · Risk-averse",
        "traits": "Needs trust built, dislikes pressure, slow to commit",
    },
    "conscientious": {
        "label": "Conscientious",
        "tagline": "Analytical · Detail-driven · Skeptical",
        "traits": "Wants data, asks deep questions, spots every gap",
    },
}

# Which DISC type to suggest for each module (deterministic fallback)
MODULE_DISC_MAP: dict[str, DiscType] = {
    "company context": "conscientious",
    "your impact": "driver",
    "ideal customer profile": "conscientious",
    "your pitch": "driver",
    "discovery questions": "steady",
    "solution mapping": "conscientious",
    "closing strategy": "driver",
    "building rapport": "steady",
    "follow up": "influencer",
    "conversation arena": "driver",  # overridden by score logic below
}


def _disc_for_module(module_name: str, avg_score: float, total_sessions: int) -> DiscType:
    """Pick a DISC type that surfaces the relevant challenge for the module."""
    name = module_name.strip().lower()

    # New users: always start gentle
    if total_sessions < 3:
        return "steady"

    # Arena is the capstone — difficulty should reflect score
    if "arena" in name:
        if avg_score < 50:
            return "steady"
        elif avg_score < 75:
            return "influencer"
        else:
            return "driver"

    # Map known modules
    for key, disc in MODULE_DISC_MAP.items():
        if key in name:
            return disc

    # Default: analytical buyer challenges most gaps
    return "conscientious"


def _difficulty_for_score(avg_score: float, total_sessions: int) -> DifficultyLevel:
    if total_sessions < 3 or avg_score < 40:
        return "beginner"
    elif avg_score < 70:
        return "intermediate"
    else:
        return "advanced"


def _build_reason(
    weak_module: str,
    disc: DiscType,
    difficulty: DifficultyLevel,
    avg_score: float,
    total_sessions: int,
) -> str:
    disc_label = DISC_META[disc]["label"]
    diff_label = difficulty.capitalize()

    if total_sessions == 0:
        return (
            f"Start with a {diff_label} {disc_label} buyer — "
            "they're collaborative and won't rush you. Good for building confidence."
        )
    if avg_score < 40:
        return (
            f"Your score on {weak_module} needs work. "
            f"A {disc_label} buyer will expose the same gaps in a low-pressure way so you can improve quickly."
        )
    if avg_score < 70:
        return (
            f"You're making progress on {weak_module}. "
            f"A {disc_label} buyer at {diff_label.lower()} difficulty will push your technique without overwhelming you."
        )
    return (
        f"Strong scores overall — time to stress-test {weak_module} "
        f"against a demanding {disc_label} buyer at {diff_label.lower()} difficulty."
    )


def build_scenario_suggestion(payload: dict[str, Any]) -> dict[str, Any] | None:
    """
    Derive a DISC + difficulty scenario suggestion from performance data.

    Payload fields (all optional with safe defaults):
        weak_module   str   — module name where score is lowest / currently active
        average_score float — 0–100 overall session average
        total_sessions int  — total practice sessions completed

    Returns a scenario_suggestion dict, or None if insufficient data.
    """
    weak_module: str = str(payload.get("weak_module") or payload.get("focus_module") or "").strip()
    avg_score: float = float(payload.get("average_score") or 0)
    total_sessions: int = int(payload.get("total_sessions") or 0)

    if not weak_module:
        return None

    disc = _disc_for_module(weak_module, avg_score, total_sessions)
    difficulty = _difficulty_for_score(avg_score, total_sessions)
    reason = _build_reason(weak_module, disc, difficulty, avg_score, total_sessions)

    return {
        "disc_type": disc,
        "difficulty": difficulty,
        "reason": reason,
        "weak_module": weak_module,
        "scenario_label": f"{DISC_META[disc]['label']} · {difficulty.capitalize()}",
        "disc_traits": DISC_META[disc]["traits"],
    }


# ─── INDUSTRY PLAYBOOKS ────────────────────────────────────────────────────────

_INDUSTRY_PLAYBOOKS: dict[str, dict[str, Any]] = {
    "automobile": {
        "headline": "Automotive-only enablement: from first call to delivery.",
        "bullets": [
            "Training Hub and practice scenarios stay in automotive retail & fleet — showroom, phone, and digital retail.",
            "Drills cover test drives, trade-ins, payment objections, and F&I handoffs with buyer-realistic bots.",
            "Hatch and lead coaching inherit OEM/dealer context so nothing drifts into unrelated verticals.",
        ],
    },
    "real_estate": {
        "headline": "Real estate sales motion — listings, buyers, and negotiations.",
        "bullets": [
            "Scenarios emphasize listing conversations, open houses, buyer qualification, and offer strategy.",
            "Objection paths reflect financing, inspection, and timing — not generic B2B software talk tracks.",
            "After signup, Training Hub filters to property and mortgage-adjacent plays only.",
        ],
    },
    "saas_b2b": {
        "headline": "B2B SaaS pipeline: discovery, ROI, and multi-threaded deals.",
        "bullets": [
            "Practice discovery, demo storytelling, security review, and champion building — SaaS-native language.",
            "Playground scenarios avoid consumer or retail scripts; everything maps to your ICP and sales motion.",
            "Hatch content weights recurring revenue, expansion, and land-and-expand patterns.",
        ],
    },
    "financial_services": {
        "headline": "Financial services — compliance-aware, trust-first selling.",
        "bullets": [
            "Talk tracks stress suitability, disclosure tone, and risk framing appropriate to regulated buyers.",
            "Scenarios skip unrelated industries; coaching aligns to wealth, lending, or insurance contexts you chose.",
            "Team benchmarks compare reps within the same vertical so coaching stays apples-to-apples.",
        ],
    },
    "healthcare": {
        "headline": "Healthcare & MedTech — stakeholder complexity and clinical credibility.",
        "bullets": [
            "Scenarios involve clinicians, procurement, and patient-outcome narratives — not generic cold outreach.",
            "Objection handling covers budget cycles, compliance, and adoption — tuned to your vertical.",
            "Training Hub filters keep content inside healthcare; other industries never surface in your workspace.",
        ],
    },
    "recruitment": {
        "headline": "Recruitment & staffing — speed, fit, and fee conversations.",
        "bullets": [
            "Practice candidate marketing, client acquisition, and fee defense with staffing-realistic dialogue.",
            "Scenarios emphasize time-to-fill, replacement guarantees, and hiring-manager alignment.",
            "Hatch and Hub stay in talent and HR buying contexts — no cross-vertical noise.",
        ],
    },
}


def _infer_industry_id_fast(payload: dict[str, Any]) -> str | None:
    tid = str(payload.get("industry_context_id") or payload.get("industry_id") or "").strip()
    if tid in VALID_INDUSTRY_IDS:
        return tid
    text = str(payload.get("industry_label") or payload.get("industry") or "").strip()
    if not text:
        return None
    lower = text.lower()
    if any(w in lower for w in ("auto", "car", "dealership", "vehicle", "oem", "automotive")):
        return "automobile"
    if any(w in lower for w in ("real estate", "property", "listing", "mortgage", "realtor")):
        return "real_estate"
    if any(w in lower for w in ("saas", "software", "b2b", "cloud", "subscription")):
        return "saas_b2b"
    if any(
        w in lower for w in ("bank", "finance", "wealth", "credit", "loan", "insurance", "fintech")
    ):
        return "financial_services"
    if any(w in lower for w in ("health", "medical", "clinic", "patient", "hospital")):
        return "healthcare"
    if any(w in lower for w in ("recruit", "staffing", "talent", "hiring")):
        return "recruitment"
    return None


def _merge_playbook(
    industry_id: str | None,
    industry_label: str,
    base_headline: str,
    base_bullets: list[str],
) -> tuple[str, list[str]]:
    if not industry_id or industry_id not in _INDUSTRY_PLAYBOOKS:
        label = industry_label.strip()
        if label:
            return (
                f"Locked to {label}: your entire SalesNest workspace follows this vertical.",
                [
                    f"Training Hub, Hatch, and practice scenarios only surface {label}-relevant plays — no other industries.",
                    "Predefined scenarios and coaching tips are filtered to this vertical after login.",
                    *base_bullets[:4],
                ],
            )
        return base_headline, base_bullets

    pb = _INDUSTRY_PLAYBOOKS[industry_id]
    headline = str(pb.get("headline", base_headline))
    merged: list[str] = []
    for b in pb.get("bullets", []):
        if isinstance(b, str) and b.strip():
            merged.append(b.strip())
    for b in base_bullets:
        if b not in merged and len(merged) < 8:
            merged.append(b)
    return headline, merged[:8]


def _heuristic_individual(payload: dict[str, Any]) -> tuple[str, list[str]]:
    role = str(payload.get("role_type") or "").strip()
    industry = str(payload.get("industry_label") or payload.get("industry") or "").strip()
    outreach = payload.get("outreach_types") or []
    if not isinstance(outreach, list):
        outreach = []

    iid = _infer_industry_id_fast(payload)

    headline = "We tailor practice scenarios to how you actually sell."
    bullets: list[str] = [
        "Your vertical locks Training Hub, Hatch, and lead coaching to one industry — no switching later from the dashboard.",
        "Pick outreach channels you use weekly so goals and drills stay relevant.",
    ]
    if industry:
        bullets.insert(
            0,
            f"Profile label: {industry} — we resolve this to a single industry track for every product area.",
        )
    if role == "manager":
        headline = "Manager path: team coaching and benchmarks stay inside your vertical."
        bullets.append(
            "Leading a team? Hatch ramp programs and comparisons use the same industry scope."
        )
    if outreach:
        top = ", ".join(str(x) for x in outreach[:3])
        bullets.append(f"Channels you selected ({top}) shape which skills we emphasize first.")

    headline, bullets = _merge_playbook(iid, industry, headline, bullets)
    return headline, bullets


def _heuristic_team(payload: dict[str, Any]) -> tuple[str, list[str]]:
    org = str(payload.get("organization_name") or "").strip()
    industry = str(payload.get("industry_label") or payload.get("industry") or "").strip()
    size = payload.get("team_size")
    iid = _infer_industry_id_fast(payload)

    headline = "One workspace for your whole revenue motion."
    bullets: list[str] = [
        "Lead sources here drive Training Hub scenario mixes — always filtered to your team's vertical.",
        "CRM connection is optional — you can wire it later without redoing onboarding.",
    ]
    if org:
        bullets.insert(0, f"Company context stays attached to {org} for every rep.")
    if industry:
        bullets.insert(
            0, f"Vertical: {industry} — Hatch, Hub, and leaderboards stay in this industry only."
        )
    try:
        n = int(size)
        if n >= 20:
            bullets.append(
                "Larger teams get more value from Hatch programs and comparison insights within the same vertical."
            )
    except (TypeError, ValueError):
        pass
    headline, bullets = _merge_playbook(iid, industry, headline, bullets)
    return headline, bullets


def _openai_enrich(
    path: Literal["individual", "team"],
    payload: dict[str, Any],
    base_headline: str,
    base_bullets: list[str],
) -> tuple[str, list[str]] | None:
    key = getattr(settings, "OPENAI_API_KEY", None) or ""
    if not key or key == "your_openai_key_here":
        return None

    system = (
        "You help sales teams onboard to SalesNest (AI training + Hatch + lead coaching). "
        "Given partial onboarding fields, return coaching copy that is STRICTLY aligned to the user's "
        "industry_label / industry_context_id. If they sell in automotive, every bullet must be automotive "
        "(dealership, test drive, F&I, etc.) — never healthcare or unrelated verticals. "
        "If industry is unknown, stay generic but never invent a different industry. "
        'JSON only: {"headline": string (max 130 chars), "bullets": string[] (max 7 items, each max 180 chars)}. '
        "Explain how Training Hub scenarios, Hatch, and coaching stay scoped to that vertical after login. "
        "Tone: confident, calm — no hype, no exclamation marks, no emojis."
    )
    user = json.dumps({"path": path, "known_fields": payload}, ensure_ascii=False)[:8000]
    try:
        with httpx.Client(timeout=18.0) as client:
            r = client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                json={
                    "model": settings.DEFAULT_CHAT_MODEL,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": user},
                    ],
                    "response_format": {"type": "json_object"},
                    "temperature": 0.35,
                },
            )
            r.raise_for_status()
            content = r.json()["choices"][0]["message"]["content"] or "{}"
            data = json.loads(content)
            h = str(data.get("headline", "")).strip() or base_headline
            raw_b = data.get("bullets")
            if isinstance(raw_b, list):
                b = [str(x).strip() for x in raw_b if str(x).strip()]
            else:
                b = []
            if not b:
                b = base_bullets
            return h[:200], b[:8]
    except Exception as e:
        logger.info("onboarding coach_hints openai skip: %s", e)
        return None


def build_coach_hints(path: str, payload: dict[str, Any]) -> dict[str, Any]:
    """
    Main entry point called by /api/onboarding/coach-hints.

    Payload (extended for home dashboard nudge):
        # existing onboarding fields
        role_type, industry_label, outreach_types, organization_name, team_size

        # NEW — home dashboard AI coach nudge fields
        weak_module    str    module name where score is lowest (or current active module)
        average_score  float  0–100 overall session average
        total_sessions int    number of practice sessions completed

    Returns:
        source           "heuristic" | "ai"
        headline         str
        bullets          list[str]
        scenario_suggestion  dict | None   — structured DISC scenario suggestion for the nudge card
    """
    p = path if path in ("individual", "team") else "individual"
    if p == "team":
        headline, bullets = _heuristic_team(payload)
    else:
        headline, bullets = _heuristic_individual(payload)

    source: Literal["heuristic", "ai"] = "heuristic"
    enriched = _openai_enrich(p, payload, headline, bullets)
    if enriched:
        headline, bullets = enriched
        source = "ai"

    # ─── Scenario suggestion (always deterministic — no AI call needed) ───────
    scenario_suggestion = build_scenario_suggestion(payload)

    return {
        "source": source,
        "headline": headline,
        "bullets": bullets[:8],
        "scenario_suggestion": scenario_suggestion,  # NEW — used by home dashboard nudge card
    }
