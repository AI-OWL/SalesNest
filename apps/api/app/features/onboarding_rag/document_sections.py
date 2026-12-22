"""Copy labeled sections out of an uploaded document.

Mock playbooks usually name the fields the product asks for: sales scripts,
top performer, core values, additional notes. Those spans are copied verbatim.
A later grounding check drops any value whose wording is not in the document.
"""

from __future__ import annotations

import re
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

_TOKEN = re.compile(r"[a-z0-9]{4,}")
_HEADING_MARK = re.compile(r"^\s{0,3}#{1,6}\s+")
_SECTION_PREFIX = re.compile(r"^\[Section:\s*(.+?)\]\s*$", re.I)
_WS = re.compile(r"\s+")

# RAG field key -> heading aliases. Longer aliases are checked first.
SECTION_ALIASES: Dict[str, Tuple[str, ...]] = {
    "sales_process.scripts_and_closing": (
        "sales scripts and closing",
        "sales scripts & closing",
        "scripts and closing",
        "sales scripts",
        "closing techniques",
        "talk tracks",
    ),
    "training.top_performer_description": (
        "top performer profile",
        "top performer description",
        "top performers",
        "top performer",
        "what great looks like",
    ),
    "communication.core_values": (
        "core values",
        "company values",
        "our values",
    ),
    "company_setup.additional_notes": (
        "additional notes",
        "additional note",
        "anything else",
        "closing notes",
        "extra context",
    ),
    "sales_process.sales_motion": (
        "sales motion",
        "how we sell",
    ),
    "products.pricing_model": (
        "pricing model",
        "pricing",
    ),
    "products.top_competitors": (
        "top competitors",
        "competitors",
    ),
    "icp.common_objections": (
        "common objections",
        "objections",
    ),
    "icp.ideal_customer_profile": (
        "ideal customer profile",
        "ideal customer",
    ),
}

# Headings that end a captured section even when they are not DNA fields.
_STOP_HEADINGS = (
    "company overview",
    "company profile",
    "about us",
    "products",
    "product overview",
    "what we sell",
    "ideal customers",
    "buyers",
    "sales process",
    "sales team",
    "training",
    "culture",
    "appendix",
)

_ALIAS_INDEX: List[Tuple[str, str]] = sorted(
    (
        (alias, key)
        for key, aliases in SECTION_ALIASES.items()
        for alias in aliases
    ),
    key=lambda item: len(item[0]),
    reverse=True,
)

_MAX_SECTION_CHARS = 4000


def normalize_heading(line: str) -> str:
    text = _HEADING_MARK.sub("", line or "").strip()
    text = text.strip(":.-–— ")
    return _WS.sub(" ", text).strip().lower()


def _alias_key(norm: str) -> Optional[str]:
    if not norm:
        return None
    for alias, key in _ALIAS_INDEX:
        if norm == alias or norm.startswith(alias + " ") or norm.startswith(alias + ":"):
            return key
    return None


def _heading_key(line: str) -> Optional[str]:
    raw = (line or "").strip()
    if not raw:
        return None
    prefix = _SECTION_PREFIX.match(raw)
    if prefix:
        # Chunk breadcrumbs keep the heading after the chunker strips the title line.
        for part in prefix.group(1).split(">"):
            key = _alias_key(normalize_heading(part))
            if key:
                return key
        return None
    if len(raw) > 90:
        return None
    # Body sentences are not headings.
    if raw.endswith((".", "?", "!")) and not _HEADING_MARK.match(raw):
        return None
    return _alias_key(normalize_heading(raw))


def _is_stop_heading(line: str) -> bool:
    raw = (line or "").strip()
    if not raw or len(raw) > 90:
        return False
    if _HEADING_MARK.match(raw):
        return True
    norm = normalize_heading(raw)
    return norm in _STOP_HEADINGS


def _inline_remainder(line: str, key: str) -> str:
    norm_line = normalize_heading(line)
    for alias, alias_key in _ALIAS_INDEX:
        if alias_key != key:
            continue
        if norm_line.startswith(alias):
            rest = norm_line[len(alias) :].lstrip(" :-–—")
            # Recover original casing from the source line when possible.
            marker = line.lower().find(alias)
            if marker >= 0:
                original = line[marker + len(alias) :].lstrip(" :-–—")
                return original.strip()
            return rest
    return ""


def extract_document_sections(text: str) -> Dict[str, str]:
    """Return verbatim section bodies keyed by RAG field key."""
    lines = (text or "").splitlines()
    found: Dict[str, List[str]] = {}
    current: Optional[str] = None
    for line in lines:
        key = _heading_key(line)
        if key:
            current = key
            found.setdefault(key, [])
            remainder = _inline_remainder(line, key)
            if remainder:
                found[key].append(remainder)
            continue
        if current and (_is_stop_heading(line) or _heading_key(line)):
            current = None
            continue
        if current:
            found[current].append(line)
    out: Dict[str, str] = {}
    for key, body_lines in found.items():
        body = "\n".join(body_lines).strip()
        body = re.sub(r"\n{3,}", "\n\n", body).strip()
        if len(body) >= 8:
            out[key] = body[:_MAX_SECTION_CHARS]
    return out


def content_tokens(value: str) -> List[str]:
    return _TOKEN.findall((value or "").lower())


def value_supported_by_context(value: object, context: str, *, min_ratio: float = 0.62) -> bool:
    """True when the value's distinctive words appear in the document text."""
    if isinstance(value, list):
        text = "\n".join(str(item) for item in value if str(item).strip())
    else:
        text = str(value or "")
    text = text.strip()
    if not text:
        return False
    blob = _WS.sub(" ", (context or "").lower())
    compact = _WS.sub(" ", text.lower())
    if len(compact) >= 12 and compact in blob:
        return True
    tokens = content_tokens(text)
    if not tokens:
        return compact in blob
    unique = list(dict.fromkeys(tokens))
    hits = sum(1 for token in unique if token in blob)
    return (hits / len(unique)) >= min_ratio


def sections_supported_by_document(sections: Dict[str, str], document: str) -> Dict[str, str]:
    return {
        key: value
        for key, value in sections.items()
        if value_supported_by_context(value, document, min_ratio=0.9)
    }


def chunk_sources_for_value(chunks: Sequence[object], value: str) -> List[object]:
    """Chunks whose text shares distinctive words with a copied section."""
    tokens = set(content_tokens(value)[:12])
    if not tokens:
        return []
    hits: List[object] = []
    for chunk in chunks:
        blob = str(getattr(chunk, "content_text", "") or "").lower()
        if sum(1 for token in tokens if token in blob) >= min(3, len(tokens)):
            hits.append(chunk)
        if len(hits) >= 3:
            break
    return hits


def field_keys() -> Iterable[str]:
    return SECTION_ALIASES.keys()
