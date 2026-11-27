"""
Retry variants for module_assessment voice certification.

Stored on the module_assessment block content as assessment_variants[] (no DB migration).
Attempt N uses variant index (N - 1) % len(variants); modules without variants keep legacy behavior.
"""

from __future__ import annotations

import hashlib
import json
import re
from typing import Any, Mapping, Optional, Sequence

ASSESSMENT_VARIANT_COUNT = 3
MODULE_STANDARD_DIFFICULTY = "standard"  # stored on variants for schema compat; voice-session ignores it

_PERSONALITY_POOL = (
    "Skeptical and data-driven",
    "Warm but guarded",
    "Direct and time-pressed",
    "Detail-oriented and risk-averse",
    "Collaborative but budget-conscious",
)

_OBJECTION_TEMPLATES = (
    "I am not convinced the ROI is real for our team.",
    "We tried something similar and it did not stick.",
    "Your price feels high compared with what we do today.",
    "I need proof this works for a company our size.",
    "I am worried about implementation time pulling my people off core work.",
)

_NAME_POOL = (
    ("Morgan Ellis", "Director of Operations"),
    ("Riley Chen", "VP of Customer Experience"),
    ("Jordan Patel", "Head of Procurement"),
    ("Casey Nguyen", "General Manager"),
    ("Taylor Brooks", "COO"),
    ("Avery Kim", "Director of Sales Operations"),
)


def variant_index_for_attempt_number(attempt_number: int, variant_count: int) -> int:
    """1-based attempt → 0-based variant index (cycles)."""
    if variant_count <= 0:
        return 0
    n = max(1, int(attempt_number))
    return (n - 1) % variant_count


def normalize_variants_list(raw: Any) -> list[dict[str, Any]]:
    """Return validated variant dicts (camelCase keys); drop invalid entries."""
    if not isinstance(raw, list):
        return []
    out: list[dict[str, Any]] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        personality = str(item.get("buyerPersonality") or item.get("buyer_personality") or "").strip()
        objection = str(item.get("primaryObjection") or item.get("primary_objection") or "").strip()
        brief = str(item.get("brief") or "").strip()
        if not personality or not objection or not brief:
            continue
        variant: dict[str, Any] = {
            "buyerPersonality": personality,
            "primaryObjection": objection,
            "difficulty": MODULE_STANDARD_DIFFICULTY,
            "brief": brief,
        }
        for key in (
            "prospectName",
            "prospectRole",
            "scenarioTitle",
            "scenarioBrief",
        ):
            val = item.get(key)
            if isinstance(val, str) and val.strip():
                variant[key] = val.strip()
        out.append(variant)
    return out


def has_valid_variants(payload: Mapping[str, Any]) -> bool:
    return len(normalize_variants_list(payload.get("assessment_variants"))) >= ASSESSMENT_VARIANT_COUNT


def select_variant(
    payload: Mapping[str, Any], *, attempt_number: int
) -> tuple[Optional[dict[str, Any]], int]:
    """
    Pick variant for this attempt. Returns (variant_or_none, variant_index).
    No variants → (None, 0).
    """
    variants = normalize_variants_list(payload.get("assessment_variants"))
    if not variants:
        return None, 0
    idx = variant_index_for_attempt_number(attempt_number, len(variants))
    return dict(variants[idx]), idx


def apply_variant_to_assessment_payload(
    base: Mapping[str, Any], variant: Optional[Mapping[str, Any]]
) -> dict[str, Any]:
    """
    Overlay variant buyer/scenario fields on the block payload.
    Objectives, certificationQuestions, and passingScore always come from base.
    Variant difficulty / trainingCase are ignored (module-level training_case only).
    """
    out = dict(base)
    if not variant:
        return out

    for key in ("prospectName", "prospectRole", "scenarioTitle"):
        val = variant.get(key)
        if isinstance(val, str) and val.strip():
            out[key] = val.strip()

    brief = str(variant.get("scenarioBrief") or "").strip()
    if not brief:
        one = str(variant.get("brief") or "").strip()
        personality = str(variant.get("buyerPersonality") or "").strip()
        objection = str(variant.get("primaryObjection") or "").strip()
        base_brief = str(base.get("scenarioBrief") or "").strip()
        if one:
            brief = one
            if personality and personality.lower() not in brief.lower():
                brief = f"{brief} They come across as {personality.lower()}."
            if objection and objection.lower() not in brief.lower():
                brief = f"{brief} Their main pushback: {objection}"
        elif base_brief:
            brief = base_brief
    if brief:
        out["scenarioBrief"] = brief

    return out


def buyer_context_appendix(variant: Optional[Mapping[str, Any]]) -> str:
    """Extra buyer cues for hatch_curriculum_digest (voice + scoring context)."""
    if not variant:
        return ""
    parts = [
        f"Buyer personality for this attempt: {variant.get('buyerPersonality')}.",
        f"Lead with this primary objection when it fits naturally: {variant.get('primaryObjection')}.",
        "Use the same certification intensity and passing bar as every attempt in this module.",
    ]
    return "\n".join(p for p in parts if p)


def variants_generation_prompt(
    *,
    module_title: str,
    base_payload: Mapping[str, Any],
    company_context: str,
    lesson_excerpt: str = "",
) -> str:
    base_json = json.dumps(
        {
            "prospectName": base_payload.get("prospectName"),
            "prospectRole": base_payload.get("prospectRole"),
            "scenarioTitle": base_payload.get("scenarioTitle"),
            "scenarioBrief": base_payload.get("scenarioBrief"),
            "objectives": base_payload.get("objectives"),
        },
        ensure_ascii=False,
    )
    return (
        f"Module title: {module_title}\n\n"
        f"Company / DNA context:\n{(company_context or '').strip()[:4000] or '(none)'}\n\n"
        f"Module teaching excerpt (ground variants in this — never generic sales filler):\n"
        f"{(lesson_excerpt or '').strip()[:3500] or '(none)'}\n\n"
        f"Primary module_assessment scenario (variant 0 should align with this; variants 1–2 must differ):\n"
        f"{base_json}\n\n"
        f"Generate exactly {ASSESSMENT_VARIANT_COUNT} assessment_variants as JSON array. "
        "Each object MUST include: buyerPersonality (specific, not a DISC label alone), "
        f"primaryObjection (module-specific), difficulty (always \"{MODULE_STANDARD_DIFFICULTY}\" on every variant), "
        "brief (one trainee-facing sentence, 'you' addressing the rep about the call), "
        "prospectName, prospectRole, scenarioTitle, scenarioBrief (2 short sentences, trainee-facing 'you'). "
        "Vary ONLY buyer personality, objection, names/roles, and briefs — NOT call intensity or difficulty. "
        "All variants test the same module skills at the same standard. "
        "Use the company name and offer from context when relevant. "
        "Return ONLY JSON: {\"assessment_variants\": [ ... ]}"
    )


def _seed_index(module_title: str, salt: str, modulo: int) -> int:
    h = hashlib.sha256(f"{module_title}|{salt}".encode()).hexdigest()
    return int(h[:8], 16) % max(1, modulo)


def build_deterministic_variants(
    base_payload: Mapping[str, Any],
    module_title: str,
    *,
    company_name: str = "",
) -> list[dict[str, Any]]:
    """Non-generic fallbacks when LLM variant generation fails."""
    base_name = str(base_payload.get("prospectName") or "Alex Rivera").strip()
    base_role = str(base_payload.get("prospectRole") or "Operations leader").strip()
    base_title = str(base_payload.get("scenarioTitle") or f"Live assessment: {module_title}").strip()
    base_brief = str(base_payload.get("scenarioBrief") or "").strip()
    company = company_name.strip() or "your company"

    variants: list[dict[str, Any]] = []
    for i in range(ASSESSMENT_VARIANT_COUNT):
        if i == 0:
            variants.append(
                {
                    "buyerPersonality": _PERSONALITY_POOL[
                        _seed_index(module_title, f"p{i}", len(_PERSONALITY_POOL))
                    ],
                    "primaryObjection": _OBJECTION_TEMPLATES[
                        _seed_index(module_title, f"o{i}", len(_OBJECTION_TEMPLATES))
                    ],
                    "difficulty": MODULE_STANDARD_DIFFICULTY,
                    "brief": base_brief.split(".")[0][:220]
                    if base_brief
                    else f"You are calling a buyer about {module_title} for {company}.",
                    "prospectName": base_name,
                    "prospectRole": base_role,
                    "scenarioTitle": base_title,
                    "scenarioBrief": base_brief or None,
                }
            )
            continue
        name, role = _NAME_POOL[_seed_index(module_title, f"n{i}", len(_NAME_POOL))]
        if name == base_name:
            name, role = _NAME_POOL[( _seed_index(module_title, f"n{i}b", len(_NAME_POOL)))]
        pers = _PERSONALITY_POOL[_seed_index(module_title, f"pv{i}", len(_PERSONALITY_POOL))]
        obj = _OBJECTION_TEMPLATES[_seed_index(module_title, f"ob{i}", len(_OBJECTION_TEMPLATES))]
        brief = (
            f"You are reaching {name} ({role}) about {module_title}; they are {pers.lower()} "
            f"and likely to push back: {obj}"
        )
        scenario_brief = (
            f"You are on a live call with {name}, {role}, practicing {module_title}. "
            f"They are {pers.lower()} and will raise: {obj}"
        )
        variants.append(
            {
                "buyerPersonality": pers,
                "primaryObjection": obj,
                "difficulty": MODULE_STANDARD_DIFFICULTY,
                "brief": brief[:280],
                "prospectName": name,
                "prospectRole": role,
                "scenarioTitle": f"{base_title} — alternate buyer",
                "scenarioBrief": scenario_brief,
            }
        )
    return variants


def parse_variants_llm_response(raw: Any) -> list[dict[str, Any]]:
    if isinstance(raw, dict):
        return normalize_variants_list(raw.get("assessment_variants"))
    if isinstance(raw, str):
        text = raw.strip()
        if text.startswith("```"):
            text = re.sub(r"^```(?:json)?\s*", "", text)
            text = re.sub(r"\s*```$", "", text)
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError:
            return []
        if isinstance(parsed, dict):
            return normalize_variants_list(parsed.get("assessment_variants"))
        if isinstance(parsed, list):
            return normalize_variants_list(parsed)
    return []