"""
Chunk Company Information context for reliable LLM calls (avoid overload, keep sections focused).
"""

from __future__ import annotations

import re
from typing import Dict, List, Tuple


def _clip(text: str, max_len: int) -> str:
    t = (text or "").strip()
    if len(t) <= max_len:
        return t
    return t[: max_len - 1] + "…"


def split_context_sections(full_context: str) -> Dict[str, str]:
    """Parse labeled sections from build_full_generation_context output."""
    sections: Dict[str, List[str]] = {}
    current = "_intro"
    for line in (full_context or "").splitlines():
        if re.match(r"^[A-Z][A-Z0-9 _/&-]+:\s*", line) and len(line) < 120:
            key = line.split(":", 1)[0].strip().lower().replace(" ", "_")
            current = key
            sections.setdefault(current, []).append(line)
        else:
            sections.setdefault(current, []).append(line)
    return {k: "\n".join(v).strip() for k, v in sections.items() if v}


def build_chunked_prompt(
    full_context: str,
    *,
    focus: str,
    max_total: int = 10_000,
) -> str:
    """
    Return a prompt-sized context string prioritizing sections relevant to `focus`.

    focus: who_we_are | mission_values | examples | certification | quiz
    """
    sections = split_context_sections(full_context)
    priority_keys: Tuple[str, ...]
    if focus == "who_we_are":
        priority_keys = (
            "_intro",
            "company",
            "website",
            "industry",
            "positioning_tagline",
            "one_pager",
            "value_props",
            "products",
            "what_we_sell",
            "icp",
        )
    elif focus == "mission_values":
        priority_keys = (
            "mission",
            "values",
            "culture",
            "standards",
            "methodology",
            "how_we_sell",
            "customer",
            "one_pager",
            "playbook",
        )
    elif focus in ("examples", "quiz"):
        priority_keys = (
            "value_props",
            "products",
            "icp",
            "objections",
            "competitors",
            "one_pager",
            "positioning_tagline",
        )
    else:  # certification / full module
        priority_keys = tuple(sections.keys())

    ordered: List[str] = []
    seen = set()
    for key in priority_keys:
        if key in sections and sections[key]:
            ordered.append(sections[key])
            seen.add(key)
    for key, body in sections.items():
        if key not in seen and body:
            ordered.append(body)

    combined = "\n\n".join(ordered) if ordered else full_context
    return _clip(combined, max_total)
