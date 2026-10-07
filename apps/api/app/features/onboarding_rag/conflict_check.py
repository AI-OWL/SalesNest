"""
Cross-document conflict validation (deterministic).

The extraction call proposes alternatives; this module decides whether they are a real
conflict. A conflict only stands when a differing value is backed by a file the primary
value does not cite — two readings of the same file are not a cross-document conflict.
"""

from __future__ import annotations

import re
from datetime import datetime
from typing import Dict, List, Mapping, Optional, Sequence, Set

from .extractor_llm import ExtractedField
from .field_registry import FieldSpec
from .schemas import AutofillSource, ConflictCandidate

_MAX_CANDIDATES = 4
_WS = re.compile(r"\s+")
_EDGE_PUNCT = re.compile(r"^[\s\"'`.,;:!\-–—•]+|[\s\"'`.,;:!\-–—•]+$")


def normalize_claim(value: object) -> str:
    """Comparison key: case, whitespace and edge punctuation do not make values different."""
    if value is None:
        return ""
    if isinstance(value, list):
        value = " ".join(str(v) for v in value)
    text = _WS.sub(" ", str(value)).strip().lower()
    return _EDGE_PUNCT.sub("", text)


def conflict_eligible(spec: FieldSpec) -> bool:
    """List fields accumulate items across documents; differing items are not contradictions."""
    return spec.kind != "list"


def _cited(
    numbers: Sequence[int],
    by_number: Mapping[int, object],
    document_dates: Mapping[str, Optional[datetime]],
) -> tuple[Set[str], List[AutofillSource]]:
    files: Set[str] = set()
    sources: List[AutofillSource] = []
    seen = set()
    for num in numbers:
        chunk = by_number.get(num)
        if chunk is None:
            continue
        filename = getattr(chunk, "filename", None)
        if not filename:
            continue
        files.add(filename)
        page = getattr(chunk, "page_no", None)
        if (filename, page) in seen:
            continue
        seen.add((filename, page))
        doc_date = document_dates.get(filename)
        sources.append(
            AutofillSource(
                filename=filename,
                page=page,
                source_type=getattr(chunk, "source_type", "document") or "document",
                document_date=doc_date.isoformat() if doc_date else None,
            )
        )
    return files, sources


def detect_field_conflict(
    spec: FieldSpec,
    ext: ExtractedField,
    by_number: Mapping[int, object],
    document_dates: Optional[Mapping[str, Optional[datetime]]] = None,
) -> Optional[List[ConflictCandidate]]:
    """Return the competing candidates (primary first) when the conflict holds, else None."""
    if not conflict_eligible(spec) or not ext.alternatives:
        return None
    dates = document_dates or {}
    primary_key = normalize_claim(ext.value)
    primary_files, primary_sources = _cited(ext.source_numbers, by_number, dates)
    if not primary_key or not primary_files:
        return None

    candidates = [
        ConflictCandidate(
            value=str(ext.value).strip(),
            sources=primary_sources,
            confidence=round(ext.confidence, 3),
        )
    ]
    seen_keys = {primary_key}
    for alt in ext.alternatives:
        key = normalize_claim(alt.value)
        if not key or key in seen_keys:
            continue
        alt_files, alt_sources = _cited(alt.source_numbers, by_number, dates)
        if not (alt_files - primary_files):
            continue
        seen_keys.add(key)
        candidates.append(
            ConflictCandidate(
                value=str(alt.value).strip(),
                sources=alt_sources,
                confidence=round(alt.confidence, 3) if alt.confidence is not None else None,
            )
        )
        if len(candidates) >= _MAX_CANDIDATES:
            break
    return candidates if len(candidates) > 1 else None


def candidate_value_set(candidates: Sequence[object]) -> Set[str]:
    """Order-insensitive identity of a conflict, used to tell re-detections from new evidence."""
    out: Set[str] = set()
    for c in candidates:
        raw = c.get("value") if isinstance(c, dict) else getattr(c, "value", None)
        key = normalize_claim(raw)
        if key:
            out.add(key)
    return out


def conflicts_from_fields(fields: Mapping[str, dict]) -> Dict[str, List[dict]]:
    """field_key -> candidate dicts for every field the pipeline marked as conflicted."""
    out: Dict[str, List[dict]] = {}
    for key, payload in fields.items():
        if isinstance(payload, dict) and payload.get("autofill") == "conflict":
            cands = payload.get("conflict_candidates") or []
            if isinstance(cands, list) and len(cands) > 1:
                out[key] = cands
    return out
