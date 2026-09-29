"""
Heuristic signals from the Hatch creation wizard for static flow planning.

No LLM calls — keyword / pattern matching on stored conversation messages.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional, Set, Tuple

logger = logging.getLogger(__name__)

# (keyword_substrings), module titles from new-hire / legacy manifests
_KEYWORD_EMPHASIS: Tuple[Tuple[Tuple[str, ...], Tuple[str, ...]], ...] = (
    (
        (
            "discovery",
            "discover",
            "question",
            "questions",
            "bant",
            "meddic",
            "spf",
            "need analysis",
        ),
        ("Discovery", "Understanding Your ICP", "Your Discovery Questions"),
    ),
    (
        (
            "icp",
            "qualif",
            "qualify",
            "fit",
            "persona",
            "ideal customer",
            "target account",
            "disqualif",
        ),
        ("Understanding Your ICP", "Company ICP"),
    ),
    (
        (
            "pitch",
            "demo",
            "feature",
            "value prop",
            "positioning",
            "messaging",
            "so what",
        ),
        ("Your Pitch", "Company Information", "Company Info"),
    ),
    (
        (
            "linkedin",
            "signal",
            "read the buyer",
            "buyer signal",
            "iceberg",
            "motivation",
            "profile",
        ),
        ("Mindset and Performance", "Discovery", "Building Rapport"),
    ),
    (
        (
            "follow up",
            "follow-up",
            "followup",
            "cadence",
            "nurture",
            "back off",
            "push",
        ),
        ("Follow-up", "Your Close", "Follow Up"),
    ),
    (
        ("objection", "reframe", "pushback", "stall"),
        ("Objection Handling", "Presenting Solutions", "Pain Killers"),
    ),
    (
        ("voicemail", "voice mail", "vm "),
        ("Leaving a Voicemail",),
    ),
    (
        (
            "cold call",
            "live call",
            "roleplay",
            "role play",
            "call sim",
            "conversation",
            "closing",
            "negotiat",
            "readiness",
        ),
        ("Live Readiness", "Your Close", "Conversation Arena"),
    ),
)

_MATERIAL_HINTS = (
    "deck",
    "slides",
    "playbook",
    "one-pager",
    "one pager",
    "training",
    "material",
    "materials",
    "document",
    "docs",
    "pdf",
    "notion",
    "confluence",
    "existing",
    "already have",
    "we have",
)

_PROCESS_HINTS = (
    "process",
    "workflow",
    "our team",
    "we always",
    "we usually",
    "sales cycle",
    "methodology",
    "sequence",
    "handoff",
)

_PAIN_TAG_KEYWORDS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("objection handling", ("objection", "pushback", "rebuttal")),
    ("discovery", ("discovery", "uncover", "questioning", "disco")),
    ("value prop", ("value prop", "articulate value", "positioning", "pitch")),
    ("ramp time", ("ramp", "onboarding", "new hire", "time to productivity")),
    ("follow up", ("follow up", "follow-up", "followup", "stall", "pipeline")),
    ("qualifying", ("qualify", "qualification", "icp", "wrong customer", "bad fit")),
    ("rapport", ("rapport", "trust", "relationship")),
)

_GOAL_TAG_KEYWORDS: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("faster ramp", ("faster ramp", "ramp faster", "shorter ramp", "onboard faster")),
    ("higher close rate", ("higher close", "close rate", "win rate", "more wins")),
    ("better discovery", ("better discovery", "stronger discovery", "improve discovery")),
    ("shorter sales cycle", ("shorter cycle", "sales cycle", "faster cycle", "reduce cycle")),
)

_PAIN_TO_MODULES: Dict[str, Tuple[str, ...]] = {
    "objection handling": ("Objection Handling", "Your Close", "Close", "Pain Killers"),
    "discovery": ("Discovery", "Your Discovery Questions"),
    "value prop": ("Your Pitch",),
    "rapport": ("Mindset and Performance", "Building Rapport"),
    "follow up": ("Follow-up", "Follow Up"),
    "qualifying": ("Understanding Your ICP", "Company ICP"),
    "ramp time": (
        "Company Information",
        "Company Info",
        "Your Role and Impact",
        "Your Role & Impact",
        "Understanding Your ICP",
        "Your Pitch",
        "Discovery",
        "Presenting Solutions",
        "Objection Handling",
        "Your Close",
        "Leaving a Voicemail",
        "Follow-up",
        "Mindset and Performance",
        "Advanced Sales Conversations",
        "Live Readiness",
    ),
}


def _user_text_blob(messages: List[dict]) -> str:
    parts: List[str] = []
    for m in messages:
        if m.get("role") != "user":
            continue
        raw = m.get("content")
        if not isinstance(raw, str):
            continue
        s = raw.strip()
        if not s or s.startswith("[SCAFFOLDING]"):
            continue
        parts.append(s)
    return "\n".join(parts)


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def _collect_emphasis(lower_blob: str) -> List[str]:
    seen: Set[str] = set()
    ordered: List[str] = []
    for keywords, modules in _KEYWORD_EMPHASIS:
        if any(kw in lower_blob for kw in keywords):
            for title in modules:
                if title not in seen:
                    seen.add(title)
                    ordered.append(title)
    return ordered[:5]


def _detect_materials(lower_blob: str) -> Optional[bool]:
    pos = any(h in lower_blob for h in _MATERIAL_HINTS)
    neg = any(
        p in lower_blob
        for p in (
            "no materials",
            "no training",
            "nothing formal",
            "don't have",
            "do not have",
            "no deck",
            "no playbook",
            "from scratch",
            "starting from scratch",
        )
    )
    if pos and not neg:
        return True
    if neg and not pos:
        return False
    if pos and neg:
        return True
    return None


def _snippets_for_nuance(
    blob: str,
    max_snippets: int = 2,
    max_len: int = 220,
    *,
    allow_generic_fallback: bool,
) -> List[str]:
    out: List[str] = []
    for line in blob.splitlines():
        line = line.strip()
        if len(line) < 12:
            continue
        low = line.lower()
        if any(h in low for h in _PROCESS_HINTS):
            out.append(line[:max_len] + ("…" if len(line) > max_len else ""))
        if len(out) >= max_snippets:
            break
    if not out and blob and allow_generic_fallback:
        first = blob.strip().split("\n")[0].strip()
        if len(first) >= 20:
            out.append(first[:max_len] + ("…" if len(first) > max_len else ""))
    return out[:max_snippets]


def _collect_tags(text: str, mapping: Tuple[Tuple[str, Tuple[str, ...]], ...]) -> List[str]:
    out: List[str] = []
    low = _normalize(text)
    for tag, kws in mapping:
        if any(kw in low for kw in kws):
            out.append(tag)
    return out


def extract_wizard_flow_signals(messages: Optional[List[dict]]) -> Dict[str, Any]:
    """
    Build lightweight signals from creation wizard messages.

    Always returns a dict (possibly empty). Never raises — callers log if needed.
    """
    try:
        if not messages:
            return {}

        blob = _user_text_blob(messages)
        if not blob:
            return {}

        lower = _normalize(blob)
        emphasis = _collect_emphasis(lower)
        materials = _detect_materials(lower)
        snippets = _snippets_for_nuance(
            blob,
            allow_generic_fallback=not emphasis and materials is None,
        )
        team_pain_points = _collect_tags(lower, _PAIN_TAG_KEYWORDS)
        team_goals = _collect_tags(lower, _GOAL_TAG_KEYWORDS)

        merged_emphasis: List[str] = []
        seen_modules: Set[str] = set()
        for module in emphasis:
            if module not in seen_modules:
                seen_modules.add(module)
                merged_emphasis.append(module)
        for pain_tag in team_pain_points:
            for module in _PAIN_TO_MODULES.get(pain_tag, ()):
                if module not in seen_modules:
                    seen_modules.add(module)
                    merged_emphasis.append(module)

        result: Dict[str, Any] = {}
        if merged_emphasis:
            result["emphasis_modules"] = merged_emphasis
        if materials is not None:
            result["has_training_materials"] = materials
        if snippets:
            result["admin_snippets"] = snippets
        if team_pain_points:
            result["team_pain_points"] = team_pain_points
        if team_goals:
            result["team_goals"] = team_goals

        return result
    except Exception:
        logger.exception("[WizardFlowSignals] extraction failed; degrading to empty signals")
        return {}


def format_wizard_signals_for_prompt(signals: Optional[Dict[str, Any]]) -> str:
    """Human-readable block for the flow planner user prompt; empty if nothing to say."""
    if not signals:
        return ""

    lines: List[str] = []
    mods = signals.get("emphasis_modules")
    if isinstance(mods, list) and mods:
        lines.append(
            "Reported focus / struggle areas align especially with these modules — "
            "add EXTRA read+quiz pairs between activities there when helpful: "
            + ", ".join(str(m) for m in mods if isinstance(m, str))
        )

    hm = signals.get("has_training_materials")
    if hm is True:
        lines.append(
            "They mentioned existing training materials or docs — slightly lighter "
            "read depth may suffice in places, but still satisfy all manifest rules."
        )
    elif hm is False:
        lines.append(
            "They indicated little or no formal training collateral — lean slightly "
            "more read+quiz scaffolding so concepts are not assumed."
        )

    snips = signals.get("admin_snippets")
    if isinstance(snips, list) and snips:
        lines.append("Process / nuance notes from the admin: " + " | ".join(str(s) for s in snips))

    pain_points = signals.get("team_pain_points")
    if isinstance(pain_points, list) and pain_points:
        lines.append(
            "The team specifically struggles in these areas: "
            + ", ".join(str(p) for p in pain_points if isinstance(p, str))
            + " — modules that address these should go deeper in reasoning and block count."
        )

    goals = signals.get("team_goals")
    if isinstance(goals, list) and goals:
        lines.append(
            "These are the outcomes the admin wants in 90 days: "
            + ", ".join(str(g) for g in goals if isinstance(g, str))
            + " — the reasoning field for relevant modules should reference them."
        )

    if not lines:
        return ""

    return (
        "ADMIN WIZARD SIGNALS (from creation Q&A — honor without breaking manifest rules):\n"
        + "\n".join(f"- {ln}" for ln in lines)
    )
