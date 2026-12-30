"""Pure builders for huddle roleplays: drill templates, walkarounds, and call replays."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Optional

from app.features.analytics_v2.overview_kpis import objection_skill, skill_for_dim

DRILL_MINUTES = 5
DRILL_PREFIX = "drill:"

# key -> (title, what the buyer does, what the rep practices, default objections)
DRILLS: dict[str, tuple[str, str, str, list[str]]] = {
    "payment": (
        "Payment Pushback Drill",
        "Push back on the monthly payment and total price, and say it is over your budget.",
        "Uncover the real budget and defend the payment without jumping to a discount.",
        ["That monthly payment is over my budget.", "I can get a lower price somewhere else."],
    ),
    "trade_in": (
        "Trade-In Pushback Drill",
        "Push back on the trade-in appraisal and insist your vehicle is worth more.",
        "Explain the appraisal clearly and keep the deal moving.",
        ["My trade-in is worth more than that.", "I got a higher online offer for my trade."],
    ),
    "product": (
        "Trim Knowledge Drill",
        "Ask pointed questions comparing trims and why a feature is worth paying for. "
        "Challenge vague or made-up answers.",
        "Connect specific trim features to what the buyer needs, without guessing specs.",
        ["What do I actually get for the higher trim?", "Why should I pay more for that?"],
    ),
    "appointment": (
        "Appointment Setting Drill",
        "You are on the phone asking about a vehicle. Try to get a price and hang up without "
        "committing to visit. Agree only if the salesperson earns it and offers specific times.",
        "Keep control of the call and lock in a specific appointment time.",
        ["Just give me your best price over the phone.", "I'll come by sometime this week."],
    ),
    "discovery": (
        "Needs Discovery Drill",
        "Give short, guarded answers. Reveal your real needs, budget, and timeline only when "
        "the salesperson asks good open-ended questions.",
        "Ask open questions to uncover needs, budget, and timeline before pitching.",
        ["I'm just looking.", "I haven't really thought about a budget."],
    ),
    "general": (
        "Buyer Objections Warmup",
        "Raise the objections buyers most often have before committing.",
        "Acknowledge each concern, find out what's behind it, and agree on a next step.",
        [],
    ),
}

_PROMO = re.compile(r"\b(rebates?|incentives?|promo(?:tion)?s?|cash back|specials?)\b", re.I)
_RULES = (
    "Get to the point quickly, push back once more on a weak answer, and soften only when the "
    "salesperson acknowledges your concern and responds with substance."
)


@dataclass
class Dna:
    company: str = ""
    pricing: str = ""
    value_props: list[str] = field(default_factory=list)
    objections: list[str] = field(default_factory=list)


@dataclass
class ScenarioSpec:
    key: str
    title: str
    description: str
    prompt: str
    objections: list[str]


def _clip(text: Any, n: int) -> str:
    return " ".join(str(text or "").split())[:n]


def dna_from_row(row: Any) -> Dna:
    if row is None:
        return Dna()
    objs = row.objections_profile if isinstance(row.objections_profile, list) else []
    vps = row.value_propositions if isinstance(row.value_propositions, list) else []
    return Dna(
        company=_clip(row.company_name, 120),
        pricing=_clip(row.pricing_context, 600),
        value_props=[_clip(v, 160) for v in vps[:5] if isinstance(v, str) and v.strip()],
        objections=[
            _clip(o.get("text"), 200)
            for o in objs
            if isinstance(o, dict) and _clip(o.get("text"), 200)
        ],
    )


def _promo_sentence(dna: Dna) -> Optional[str]:
    for sentence in re.split(r"(?<=[.!?])\s+|\n", " ".join([dna.pricing, *dna.value_props])):
        if _PROMO.search(sentence):
            return _clip(sentence, 240)
    return None


def _grounding(dna: Dna) -> str:
    parts = []
    if dna.company:
        parts.append(f"You are shopping at {dna.company}.")
    if dna.pricing:
        parts.append(f"Pricing context: {dna.pricing}")
    return (" " + " ".join(parts)) if parts else ""


def drill_title(key: str, dna: Dna) -> str:
    if key == "payment" and _promo_sentence(dna):
        return "Rebate & Payment Drill"
    return DRILLS[key][0]


def drill_spec(key: str, dna: Dna) -> ScenarioSpec:
    _, behavior, goal, defaults = DRILLS[key]
    known = [o for o in dna.objections if key == "general" or objection_skill(o) == key][:3]
    objections = known or defaults
    prompt = f"This is a focused {DRILL_MINUTES}-minute practice drill. {behavior} {_RULES}"
    promo = _promo_sentence(dna) if key == "payment" else None
    if promo:
        prompt += f" Ask how current offers apply to you. Offers on file: {promo}"
    if objections:
        prompt += " Objections to use: " + " | ".join(objections)
    return ScenarioSpec(
        DRILL_PREFIX + key,
        drill_title(key, dna),
        f"{DRILL_MINUTES}-minute drill. {goal}",
        prompt + _grounding(dna),
        objections,
    )


def unit_label(unit: Any) -> str:
    return " ".join(str(p) for p in (unit.year, unit.make, unit.model, unit.trim) if p)


def walkaround_spec(unit: Any, dna: Dna) -> ScenarioSpec:
    label = unit_label(unit)
    objections = [
        "Why has this one been sitting here so long?",
        "You must have room to come down on the price.",
        "What makes this trim better than the others?",
    ]
    # The spiff is internal, so it stays in the rep-facing brief and out of the buyer's prompt.
    prompt = (
        f"You are on the lot looking at a {label}. Ask the salesperson to walk you around it "
        "and explain its features and why this trim fits you. You suspect it has been on the "
        f"lot a while and expect a deal. {_RULES} Do not invent specs or prices yourself. "
        "Objections to use: " + " | ".join(objections) + _grounding(dna)
    )
    if dna.value_props:
        prompt += " What this dealership says sets it apart: " + "; ".join(dna.value_props)
    brief = (
        f"Walk a shopper around the {label} ({unit.days_on_lot} days on lot) and turn its "
        "features into reasons to buy."
    )
    if unit.spiff_bonus:
        brief += f" Spiff on this unit: ${float(unit.spiff_bonus):,.0f}."
    return ScenarioSpec(f"unit:{unit.id}", f"{label} Walkaround", brief, prompt, objections)


def call_spec(session_id: Any, analysis: dict, dims: dict[str, int], dna: Dna) -> ScenarioSpec:
    """Replay the weakest moment of a real call for the rep who took it."""
    coaching = analysis.get("rep_coaching")
    coaching = coaching if isinstance(coaching, dict) and coaching else analysis
    handling = coaching.get("objection_handling")
    raised = handling.get("objections") if isinstance(handling, dict) else None
    missed = [
        _clip(o.get("objection"), 200)
        for o in (raised if isinstance(raised, list) else [])
        if isinstance(o, dict) and o.get("objection") and o.get("overcome") is not True
    ][:3]
    gaps = coaching.get("improvements")
    gaps = [_clip(g, 240) for g in (gaps if isinstance(gaps, list) else [])[:3] if g]

    ranked = sorted(
        (d for d in dims if d == "objection_handling" or skill_for_dim(d)), key=dims.get
    )
    key = next((k for k in map(skill_for_dim, ranked) if k), "general")
    if ranked and ranked[0] == "objection_handling":
        key = next((k for k in map(objection_skill, missed) if k), "general")
    title, behavior, goal, defaults = DRILLS[key]
    objections = missed or defaults
    prompt = (
        f"Replay a recent sales call so the salesperson can practice it again. {behavior} {_RULES}"
    )
    if gaps:
        prompt += " Give the salesperson chances to work on: " + " | ".join(gaps)
    if objections:
        prompt += " Objections to use: " + " | ".join(objections)
    return ScenarioSpec(
        f"call:{session_id}",
        f"Call Replay: {title}",
        f"Practice a moment from a recent call. {gaps[0] if gaps else goal}",
        prompt + _grounding(dna),
        objections,
    )
