"""
Heuristic signals from the Hatch creation wizard for static flow planning.

No LLM calls — keyword / pattern matching on stored conversation messages.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional, Set, Tuple

logger = logging.getLogger(__name__)

# (keyword_substrings), module titles from MODULE_MANIFEST / static template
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
        ("Who the Buyer Is", "Reading the Buyer"),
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
        ("Who the Buyer Is",),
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
        ("Understanding the Product",),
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
        ("Reading the Buyer",),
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
        ("Push, Back Off & Follow Up",),
    ),
    (
        ("objection", "reframe", "pushback", "stall"),
        ("Understanding Objections", "Handling Objections Live"),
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
        ),
        ("Handling Objections Live", "Conversation Arena"),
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

        result: Dict[str, Any] = {}
        if emphasis:
            result["emphasis_modules"] = emphasis
        if materials is not None:
            result["has_training_materials"] = materials
        if snippets:
            result["admin_snippets"] = snippets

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

    if not lines:
        return ""

    return (
        "ADMIN WIZARD SIGNALS (from creation Q&A — honor without breaking manifest rules):\n"
        + "\n".join(f"- {ln}" for ln in lines)
    )
