"""Shared grounding + anti-hallucination harness for library course wizard LLM calls."""

from __future__ import annotations

import re
from typing import Tuple

# Keep in sync with library_course_gen._DNA_PRIMARY (wizard + outline + content).
SOURCE_PRIORITY = (
    "SOURCE PRIORITY: Company Information is the primary source for product, offer, policies, "
    "rules, buyers, objections, methodology, and examples. "
    "Wizard goal, outcomes, difficulty, length, format, selling situations, skills, and topics "
    "are multipliers that shape emphasis — they must not replace Company Information. "
    "WEB / MARKET intelligence is secondary: use it only for industry phrasing or context gaps; "
    "never invent product features, pricing, or competitors from the open web when making a "
    "product or company course."
)

_META_LEADS = re.compile(
    r"^(here(?:'s| is)|sure[,!]?|as an ai|i(?:'ve| have) improved|improved version|"
    r"certainly[,!]?|of course[,!]?)[:\s-]*",
    re.I,
)
_MD_FENCE = re.compile(r"^```(?:\w+)?\s*|\s*```$", re.M)
_MD_BOLD = re.compile(r"\*\*([^*]+)\*\*|__([^_]+)__")
_EM_DASH = re.compile(r"[—–]")


def split_company_vs_web(full_context: str) -> Tuple[str, str]:
    """Split a full generation context into primary DNA vs secondary web/market blocks."""
    text = (full_context or "").strip()
    if not text:
        return (
            "(No Company Information on file yet. Stay generic about skills; do not invent product facts.)",
            "(none)",
        )
    markers = (
        "WEB / MARKET INTELLIGENCE:",
        "WEB SOURCES INGESTED:",
        "ADDITIONAL AI INSIGHTS",
    )
    cut = len(text)
    for m in markers:
        i = text.find(m)
        if i >= 0:
            cut = min(cut, i)
    company = text[:cut].strip() or text
    web = text[cut:].strip() if cut < len(text) else "(none)"
    return company[:9000], (web[:2500] if web else "(none)")


def sanitize_improved_text(raw: str, *, field: str, fallback: str) -> str:
    """Strip markdown/meta and enforce field length budgets."""
    t = (raw or "").strip()
    if not t:
        return (fallback or "").strip()
    t = _MD_FENCE.sub("", t).strip()
    t = _MD_BOLD.sub(lambda m: m.group(1) or m.group(2) or "", t)
    t = _EM_DASH.sub(",", t)
    # Drop leading assistant fluff on first line only
    lines = t.splitlines()
    if lines:
        lines[0] = _META_LEADS.sub("", lines[0]).strip()
        t = "\n".join(lines).strip()
    # Reject obvious refusal / gibberish
    low = t.lower()
    if any(
        x in low
        for x in (
            "as an ai",
            "i cannot",
            "i can't help",
            "language model",
            "here is an improved",
        )
    ):
        return (fallback or "").strip() or t

    budgets = {"goal": 500, "expectations": 700, "notes": 1600}
    cap = budgets.get(field, 800)
    if len(t) > cap:
        t = t[: cap - 1].rsplit(" ", 1)[0].rstrip(",;:") + "."

    if len(t) < 12:
        return (fallback or "").strip() or t
    return t
