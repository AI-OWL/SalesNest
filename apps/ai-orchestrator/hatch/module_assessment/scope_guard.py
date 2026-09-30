"""
Module-parameterized scope guard for module_assessment LLM fields.

Rejects scenarioBrief / objectives / certificationQuestions that drift into other
modules' skills. Vocabulary aligns with MODULE_SKILL_SCOPE (bot digest scope line).
Advanced / Live Readiness are intentionally broad and always pass.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

logger = logging.getLogger(__name__)

# Display titles → skill-scope sentence (also used by hatch_curriculum_digest.j2).
MODULE_SKILL_SCOPE: dict[str, str] = {
    "Company Information": (
        "accurately explain the company — what it does, who it serves, and how it helps customers"
    ),
    "Company Information — Overview": (
        "accurately explain the company — what it does, who it serves, and how it helps customers"
    ),
    "Your Role and Impact": (
        "clearly explain their role, responsibilities, and how their work impacts customers"
    ),
    "Your Role & Impact": (
        "clearly explain their role, responsibilities, and how their work impacts customers"
    ),
    "Understanding Your ICP": "describe the ideal customer, common pains, and buying motivations",
    "Company ICP": "describe the ideal customer, common pains, and buying motivations",
    "Your Pitch": "deliver a clear, confident opening and articulate value in buyer language",
    "Your Discovery Questions": (
        "ask strong open-ended questions and listen actively to uncover pain"
    ),
    "Discovery": "ask strong open-ended questions and listen actively to uncover pain",
    "Presenting Solutions": "connect your stated pains to a tailored solution in plain language",
    "Pain Killers": "map what you said in discovery to specific capabilities and proof",
    "Objection Handling": (
        "listen to your concerns, clarify, and respond credibly without being defensive"
    ),
    "Your Close": "recognize buying signals and ask for commitment with confidence",
    "Close": "recognize buying signals and ask for commitment with confidence",
    "Leaving a Voicemail": "leave a concise, clear voicemail that gives a reason to call back",
    "Follow-up": "follow up with value, reference the prior conversation, and propose a next step",
    "Follow Up": "follow up with value, reference the prior conversation, and propose a next step",
    "Mindset & Performance": "stay composed, professional, and resilient under pressure",
    "Building Rapport": "read social cues, adapt communication style, and build trust naturally",
    # Intentionally wide — full/multi-skill modules (guard never rejects on scope needles).
    "Advanced Sales Conversations": (
        "navigate multi-stakeholder conversations, negotiation basics, and buyer behavior"
    ),
    "Live Readiness": (
        "execute a full sales flow — intro, discovery, solution, objections, and close"
    ),
}

# Keys that must never be narrowed by violation needles.
_BROAD_SCOPE_KEYS = frozenset({"advanced", "live"})

# Canonical key → phrases that belong to OTHER skills (reject if present).
_MODULE_SCOPE_VIOLATIONS: dict[str, Tuple[str, ...]] = {
    "company_dna": (
        "multi-scenario",
        "multiple scenarios",
        "cold call",
        "warm lead",
        "earn the next step",
        "handle early resistance",
        "early resistance",
        "ask for commitment",
        "buying signal",
        "layered objection",
        "handle objection",
        "open-ended discovery",
        "uncover pain and motivation",
        "full sales flow",
        "end-to-end certification",
    ),
    "role_impact": (
        "multi-scenario",
        "multiple scenarios",
        "cold call",
        "warm lead",
        "inbound",
        "networking",
        "earn the next step",
        "next step",
        "next-step",
        "handle early resistance",
        "early resistance",
        "ideal customer",
        "pain points",
        "open-ended question",
        "uncover pain",
        "ask for commitment",
        "buying signal",
        "handle objection",
        "layered objection",
        "demonstrate how",
        "addresses them",
        "full sales flow",
        "end-to-end certification",
    ),
    "icp": (
        "multi-scenario",
        "multiple scenarios",
        "cold call",
        "warm lead",
        "earn the next step",
        "handle early resistance",
        "ask for commitment",
        "buying signal",
        "handle objection",
        "layered objection",
        "full sales flow",
        "end-to-end certification",
        "what is your role within",
        "kpi",
    ),
    "pitch": (
        "multi-scenario",
        "multiple scenarios",
        "cold call",
        "warm lead",
        "inbound",
        "networking",
        "early resistance",
        "handle early resistance",
        "earn the next step",
        "next step",
        "next-step",
        "full sales flow",
        "end-to-end certification",
        "ask for commitment",
        "layered objection",
        "handle objection",
        "open-ended discovery",
        "uncover pain and motivation",
    ),
    "discovery": (
        "multi-scenario",
        "multiple scenarios",
        "earn the next step",
        "ask for commitment",
        "buying signal",
        "handle objection",
        "layered objection",
        "full sales flow",
        "end-to-end certification",
        "cold call, warm lead",
    ),
    "solutions": (
        "multi-scenario",
        "multiple scenarios",
        "earn the next step",
        "ask for commitment",
        "buying signal",
        "handle objection",
        "layered objection",
        "full sales flow",
        "end-to-end certification",
        "open-ended discovery",
        "cold call, warm lead",
    ),
    "objection": (
        "multi-scenario",
        "multiple scenarios",
        "earn the next step",
        "ask for commitment",
        "buying signal",
        "full sales flow",
        "end-to-end certification",
        "open-ended discovery",
        "cold call, warm lead",
        "uncover pain and motivation",
    ),
    "close": (
        "multi-scenario",
        "multiple scenarios",
        "cold call, warm lead",
        "full sales flow",
        "end-to-end certification",
        "open-ended discovery",
        "uncover pain and motivation",
        "handle early resistance",
    ),
    "voicemail": (
        "multi-scenario",
        "full sales flow",
        "end-to-end certification",
        "ask for commitment",
        "layered objection",
        "open-ended discovery",
        "earn the next step",
    ),
    "followup": (
        "multi-scenario",
        "full sales flow",
        "end-to-end certification",
        "cold call, warm lead",
        "handle early resistance",
        "layered objection",
    ),
    "mindset": (
        "multi-scenario",
        "full sales flow",
        "end-to-end certification",
        "cold call, warm lead",
        "ask for commitment",
        "layered objection",
        "open-ended discovery",
    ),
    "rapport": (
        "multi-scenario",
        "full sales flow",
        "end-to-end certification",
        "ask for commitment",
        "layered objection",
        "earn the next step",
    ),
}

# Soft reject for unknown / custom module titles (no hard skill map).
_GENERIC_VIOLATIONS = (
    "your goal is to demonstrate",
    "your goal is to sell",
    "your goal is to pitch",
    "prove you can",
    "prove readiness",
    "multi-scenario certification",
    "multiple scenarios",
)

# scenarioBrief is TRAINEE-facing (Situation card). Reject bot/evaluator self-address.
_BOT_AUDIENCE_FRAMING = (
    "you are a buyer",
    "you are a curious buyer",
    "you are a prospective buyer",
    "you are a prospective customer",
    "you are a business decision-maker",
    "you are a skeptical",
    "you are a sales enablement",
    "evaluating whether this person",
    "evaluating whether this rep",
    "evaluating whether the rep",
)


def is_trainee_facing_brief(text: str) -> bool:
    """True if scenarioBrief addresses the sales-rep trainee, not the bot/buyer."""
    lower = (text or "").lower().strip()
    if not lower:
        return True
    return not any(n in lower for n in _BOT_AUDIENCE_FRAMING)

_TITLE_TO_KEY: Tuple[Tuple[str, str], ...] = (
    ("Company Information", "company_dna"),
    ("company info", "company_dna"),
    ("company overview", "company_dna"),
    ("role and impact", "role_impact"),
    ("role & impact", "role_impact"),
    ("understanding your icp", "icp"),
    ("company icp", "icp"),
    ("your pitch", "pitch"),
    ("discovery", "discovery"),
    ("presenting solutions", "solutions"),
    ("pain killers", "solutions"),
    ("objection", "objection"),
    ("your close", "close"),
    ("leaving a voicemail", "voicemail"),
    ("voicemail", "voicemail"),
    ("follow-up", "followup"),
    ("follow up", "followup"),
    ("mindset", "mindset"),
    ("building rapport", "rapport"),
    ("advanced sales", "advanced"),
    ("live readiness", "live"),
)


def resolve_module_scope_key(module_key_or_title: str) -> Optional[str]:
    """Map a module title or canonical key to a scope key."""
    raw = (module_key_or_title or "").strip()
    if not raw:
        return None
    if raw in _MODULE_SCOPE_VIOLATIONS or raw in _BROAD_SCOPE_KEYS:
        return raw
    lower = raw.lower()
    for needle, key in _TITLE_TO_KEY:
        if needle in lower:
            return key
    return None


def skill_scope_for_title(module_title: str) -> str:
    """Sentence for hatch_curriculum_digest.j2; empty if unknown."""
    return MODULE_SKILL_SCOPE.get(module_title or "") or ""


def is_text_in_module_scope(text: str, module_key_or_title: str) -> bool:
    """
    True if prose stays within this module's skill boundary.

    Advanced / Live Readiness always return True. Unknown titles only reject
    blatant seller / multi-scenario framing.
    """
    lower = (text or "").lower()
    if not lower.strip():
        return True
    key = resolve_module_scope_key(module_key_or_title)
    if key in _BROAD_SCOPE_KEYS:
        return True
    if key is None:
        return not any(n in lower for n in _GENERIC_VIOLATIONS)
    needles = _MODULE_SCOPE_VIOLATIONS.get(key) or ()
    return not any(n in lower for n in needles)


def filter_scoped_strings(
    items: Optional[Iterable[Any]],
    module_key_or_title: str,
    *,
    limit: int = 8,
) -> List[str]:
    """Keep non-empty strings that pass the module scope guard."""
    if not items:
        return []
    out: List[str] = []
    for item in items:
        s = str(item).strip()
        if s and is_text_in_module_scope(s, module_key_or_title):
            out.append(s)
        if len(out) >= limit:
            break
    return out


# Registry / demo names that must never appear unless they are THIS tenant.
_FOREIGN_SAMPLE_COMPANIES = (
    "helix saas",
    "placeholder corp",
    "placeholder inc",
    "northwind logistics",
    "cloudbase",
)


def company_name_from_generation_context(ctx: str) -> str:
    for line in (ctx or "").splitlines():
        if line.strip().upper().startswith("COMPANY:"):
            return line.split(":", 1)[1].strip()
    return ""


def _needle_is_this_company(needle: str, this_company: str) -> bool:
    t = (this_company or "").strip().lower()
    n = (needle or "").strip().lower()
    if not t or not n:
        return False
    return n in t or t in n


def mentions_foreign_sample_company(text: str, this_company: str = "") -> bool:
    lower = (text or "").lower()
    for needle in _FOREIGN_SAMPLE_COMPANIES:
        if needle in lower and not _needle_is_this_company(needle, this_company):
            return True
    if re.search(r"\bhelix\b", lower) and not _needle_is_this_company("helix", this_company):
        return True
    return False


def rewrite_foreign_sample_companies(text: str, this_company: str) -> str:
    out = text or ""
    replacement = (this_company or "").strip() or "this company"
    pairs = (
        (r"Helix SaaS", replacement),
        (r"Placeholder Corp", replacement),
        (r"Placeholder Inc", replacement),
        (r"Northwind Logistics", replacement),
        (r"CloudBase", replacement),
        (r"\bHelix\b", replacement),
    )
    for pat, repl in pairs:
        bare = re.sub(r"\\b", "", pat)
        if _needle_is_this_company(bare, this_company):
            continue
        out = re.sub(pat, repl, out, flags=re.IGNORECASE)
    return out


def guard_assessment_llm_fields(
    module_key_or_title: str,
    *,
    candidate_brief: Optional[str],
    fallback_brief: str,
    candidate_objectives: Optional[Sequence[Any]] = None,
    fallback_objectives: Optional[Sequence[str]] = None,
    candidate_questions: Optional[Sequence[Any]] = None,
    fallback_questions: Optional[Sequence[str]] = None,
    company_name: str = "",
) -> Dict[str, Any]:
    """
    Apply skill-scope + trainee-audience guards to LLM assessment fields.

    scenarioBrief is Situation-card copy for the sales-rep trainee — reject bot/buyer
    self-address ("You are a buyer…") and out-of-scope skill drift.
    """
    brief = (fallback_brief or "").strip()
    if isinstance(candidate_brief, str) and candidate_brief.strip():
        cleaned = candidate_brief.strip()
        in_scope = is_text_in_module_scope(cleaned, module_key_or_title)
        trainee_ok = is_trainee_facing_brief(cleaned)
        company_ok = not mentions_foreign_sample_company(cleaned, company_name)
        if in_scope and trainee_ok and company_ok:
            brief = cleaned
        else:
            if not company_ok:
                reason = "other-company sample"
            elif not trainee_ok:
                reason = "bot-framed audience"
            else:
                reason = "out of scope"
            logger.info(
                "module_assessment scenarioBrief rejected (%s for %r); keeping fallback",
                reason,
                module_key_or_title,
            )

    if brief and not is_trainee_facing_brief(brief):
        brief = default_trainee_scenario_brief(module_key_or_title, company_name)
    if brief and mentions_foreign_sample_company(brief, company_name):
        brief = default_trainee_scenario_brief(module_key_or_title, company_name)

    objectives: List[str]
    if candidate_objectives is not None:
        scoped = filter_scoped_strings(candidate_objectives, module_key_or_title)
        if scoped:
            objectives = scoped
        else:
            objectives = [str(x).strip() for x in (fallback_objectives or []) if str(x).strip()]
    else:
        objectives = [str(x).strip() for x in (fallback_objectives or []) if str(x).strip()]

    questions: List[str]
    if candidate_questions is not None:
        scoped_q = filter_scoped_strings(candidate_questions, module_key_or_title)
        if scoped_q:
            questions = scoped_q
        else:
            questions = [str(x).strip() for x in (fallback_questions or []) if str(x).strip()]
    else:
        questions = [str(x).strip() for x in (fallback_questions or []) if str(x).strip()]

    return {
        "scenarioBrief": brief,
        "objectives": objectives,
        "certificationQuestions": questions,
    }


def default_trainee_scenario_brief(module_title: str, company_name: str = "") -> str:
    """Trainee-facing Situation card fallback (sales rep calling the buyer bot)."""
    title = (module_title or "this module").strip() or "this module"
    co = (company_name or "").strip()
    if co:
        return (
            f"You're about to call a {co} prospect for a short voice check on {title}. "
            f"You represent {co}; Hatch plays the customer. Use only what you learned in "
            "this module — explain clearly, stay conversational, and answer their questions."
        )
    return (
        f"You're about to call a buyer for a short voice check on {title}. "
        "You are the sales rep; Hatch plays the customer. Use what you learned in this "
        "module — explain clearly, stay conversational, and answer their questions."
    )


def ensure_trainee_facing_brief(
    brief: Optional[str], module_title: str = "", company_name: str = ""
) -> str:
    """Return brief if trainee-facing; otherwise a safe Situation-card fallback."""
    text = (brief or "").strip()
    if (
        text
        and is_trainee_facing_brief(text)
        and not mentions_foreign_sample_company(text, company_name)
    ):
        return text
    return default_trainee_scenario_brief(module_title, company_name)


def lock_assessment_payload_to_company(
    payload: Dict[str, Any],
    module_title: str,
    company_name: str = "",
) -> Dict[str, Any]:
    """Strip sample-company names (Helix, Placeholder Corp, …) from assessment copy."""
    out = dict(payload)
    keys = ("scenarioBrief", "scenarioTitle", "prospectRole", "instruction")
    blob = " ".join(str(out.get(k) or "") for k in keys)
    if not mentions_foreign_sample_company(blob, company_name):
        role = str(out.get("prospectRole") or "")
        if company_name and "placeholder" in role.lower():
            out["prospectRole"] = f"Decision maker · {company_name} prospect"
        return out
    for k in keys:
        val = out.get(k)
        if isinstance(val, str) and val.strip():
            out[k] = rewrite_foreign_sample_companies(val, company_name)
    if mentions_foreign_sample_company(str(out.get("scenarioBrief") or ""), company_name):
        out["scenarioBrief"] = default_trainee_scenario_brief(module_title, company_name)
    role = str(out.get("prospectRole") or "")
    if company_name and mentions_foreign_sample_company(role, company_name):
        out["prospectRole"] = f"Decision maker · {company_name} prospect"
    return out


def default_buyer_scenario_brief(module_title: str, company_name: str = "") -> str:
    """Deprecated alias — Situation briefs are trainee-facing."""
    return default_trainee_scenario_brief(module_title, company_name)
