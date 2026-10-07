"""Grounded fact extraction. A candidate survives only if the source text actually says it."""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.features.open_house.catalog import CANONICAL_FIELDS, FACT_GROUPS
from app.features.provenance.grounding import NOT_VERIFIED, claim_problems, protected_trait_problems

MAX_FACTS = 30
PAGE_BREAK = "\f"

CANONICAL_GROUP = {key: group for group, key, _label in CANONICAL_FIELDS}

KEY_ALIASES = {
    "price": "list_price",
    "asking_price": "list_price",
    "listing_price": "list_price",
    "bedrooms": "beds",
    "bed": "beds",
    "bathrooms": "baths",
    "bath": "baths",
    "square_feet": "sqft",
    "square_footage": "sqft",
    "living_area": "sqft",
    "sq_ft": "sqft",
    "mls": "mls_id",
    "mls_number": "mls_id",
    "mls_no": "mls_id",
    "street_address": "address",
    "hoa": "hoa_fee",
    "hoa_dues": "hoa_fee",
    "type": "property_type",
    "home_type": "property_type",
    "lot": "lot_size",
    "school": "school_district",
}

_STREET_WORDS = {
    "street": "st",
    "avenue": "ave",
    "road": "rd",
    "drive": "dr",
    "lane": "ln",
    "court": "ct",
    "boulevard": "blvd",
    "place": "pl",
    "terrace": "ter",
    "circle": "cir",
    "parkway": "pkwy",
    "highway": "hwy",
    "north": "n",
    "south": "s",
    "east": "e",
    "west": "w",
    "apartment": "apt",
    "suite": "ste",
}


@dataclass(frozen=True)
class GroundedFact:
    field_group: str
    field_key: str
    value: str
    source_detail: str


def normalize_key(raw: str) -> str:
    key = re.sub(r"[^a-z0-9]+", "_", (raw or "").strip().lower()).strip("_")[:48]
    return KEY_ALIASES.get(key, key)


def normalize_address(address: str | None) -> str | None:
    """Match key for one real-world address. Not shown to users."""
    text = (address or "").lower()
    text = re.sub(r"[#.,]", " ", text)
    words = [_STREET_WORDS.get(word, word) for word in re.split(r"\s+", text) if word]
    key = " ".join(words).strip()
    if len(key) < 6 or not re.search(r"\d", key):
        return None
    return key


def _squash(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip().lower()


def _grounded(value: str, evidence: str, source: str) -> bool:
    source_n = _squash(source)
    if claim_problems(value, [source]):
        return False
    quote = _squash(evidence)
    if quote and len(quote) >= 3:
        return quote in source_n
    words = re.findall(r"[a-z]{4,}", value.lower())
    if words:
        return any(word in source_n for word in words)
    return bool(re.search(r"\d", value))


def page_for(source: str, evidence: str) -> int | None:
    """1-based page when the text carries page breaks from the PDF reader."""
    if PAGE_BREAK not in (source or ""):
        return None
    quote = _squash(evidence)
    if not quote:
        return None
    for index, page in enumerate(source.split(PAGE_BREAK), start=1):
        if quote in _squash(page):
            return index
    return None


def grounded_facts(
    candidates: list[dict],
    source: str,
    *,
    source_label: str,
    hint: str | None = None,
) -> list[GroundedFact]:
    """Keep candidates whose value and quote appear in the source. Never fills a gap."""
    kept: dict[str, GroundedFact] = {}
    for row in candidates or []:
        if not isinstance(row, dict):
            continue
        value = str(row.get("value") or "").strip()
        if not value or value == NOT_VERIFIED or len(value) > 400:
            continue
        key = normalize_key(str(row.get("field_key") or ""))
        if not key:
            continue
        group = CANONICAL_GROUP.get(key) or str(row.get("field_group") or "").strip().lower()
        if group not in FACT_GROUPS:
            group = hint if hint in FACT_GROUPS else "agent_notes"
        evidence = str(row.get("evidence") or "")
        if not _grounded(value, evidence, source):
            continue
        if protected_trait_problems(value):
            continue
        page = page_for(source, evidence or value)
        detail = f"{source_label} · p.{page}" if page else source_label
        if key not in kept:
            kept[key] = GroundedFact(
                field_group=group, field_key=key, value=value[:240], source_detail=detail
            )
        if len(kept) >= MAX_FACTS:
            break
    return list(kept.values())


_FALLBACK_PATTERNS: tuple[tuple[str, str, str], ...] = (
    ("identity", "mls_id", r"\bMLS\s*(?:#|no\.?|number|id)?\s*[:\-]?\s*([A-Z0-9\-]{5,})"),
    ("property", "list_price", r"(\$\s?\d[\d,]{3,}(?:\.\d{2})?)"),
    ("property", "beds", r"\b(\d{1,2})\s*(?:bd|beds?|bedrooms?)\b"),
    ("property", "baths", r"\b(\d{1,2}(?:\.\d)?)\s*(?:ba|baths?|bathrooms?)\b"),
    ("property", "sqft", r"\b(\d[\d,]{2,})\s*(?:sq\.?\s*ft|sqft|square feet)\b"),
    ("property", "year_built", r"\b(?:built in|year built[:\s]*)\s*((?:18|19|20)\d{2})\b"),
    (
        "identity",
        "address",
        r"\b(\d{1,6}\s+[A-Za-z0-9.\s]{2,40}?\s(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Ct|Court|Blvd|Boulevard|Way|Pl|Place|Ter|Terrace|Cir|Circle)\b\.?(?:,\s*[A-Za-z .]+)?)",
    ),
)


def fallback_candidates(text: str) -> list[dict]:
    """Model-free extraction for when no LLM key is configured. Same grounding applies after."""
    found: list[dict] = []
    for group, key, pattern in _FALLBACK_PATTERNS:
        match = re.search(pattern, text or "", re.IGNORECASE)
        if not match:
            continue
        value = match.group(1).strip()
        found.append(
            {"field_group": group, "field_key": key, "value": value, "evidence": match.group(0)}
        )
    return found


def candidate_value(facts: list[GroundedFact], key: str) -> str | None:
    for fact in facts:
        if fact.field_key == key:
            return fact.value
    return None
