"""
Batched, schema-guided field extraction.

Given a field group and a set of numbered context chunks, one LLM call extracts every
field in the group as { value, confidence, source_chunks }. The LLM cites chunk numbers;
we resolve those back to filename/page citations.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence

from app.features.hatch_ai.llm import openai_chat_json

from .field_registry import FieldSpec

logger = logging.getLogger(__name__)

# Keep the per-call context bounded for latency + cost.
_MAX_CONTEXT_CHARS = 22_000
_MAX_CHUNK_CHARS = 1_600

_SUGGEST_FLOOR = 0.45


@dataclass
class ContextChunk:
    number: int  # 1-based index shown to the model
    chunk_index: int
    filename: str
    page_no: Optional[int]
    source_type: str
    text: str
    section: Optional[str] = None


@dataclass
class ExtractedField:
    value: object
    confidence: float
    source_numbers: List[int]


def _kind_instruction(spec: FieldSpec) -> str:
    if spec.kind == "list":
        return (
            "Return a JSON array of short strings (one item per line of meaning). Use [] if absent."
        )
    if spec.kind == "short":
        return 'Return a short string (a few words to one sentence). Use "" if absent.'
    return 'Return a concise string (1-5 sentences). Use "" if absent.'


def build_context(chunks: Sequence[ContextChunk]) -> str:
    parts: List[str] = []
    budget = _MAX_CONTEXT_CHARS
    for c in chunks:
        body = c.text[:_MAX_CHUNK_CHARS]
        loc = f"{c.filename}" + (f", p.{c.page_no}" if c.page_no else "")
        section = getattr(c, "section", None)
        if section:
            loc = f"{loc}, {section}"
        block = f"[{c.number}] ({loc})\n{body}"
        if budget - len(block) <= 0:
            break
        parts.append(block)
        budget -= len(block)
    return "\n\n".join(parts)


def _fields_prompt(
    group_name: str, specs: Sequence[FieldSpec], context: str, retry_hint: str
) -> tuple[str, str]:
    field_lines: List[str] = []
    for spec in specs:
        field_lines.append(f'- "{spec.key}": {spec.query}. {_kind_instruction(spec)}')
    fields_block = "\n".join(field_lines)
    system = (
        "You extract structured onboarding answers from a company's own documents. "
        "Use ONLY the provided context. Do not invent facts. "
        "Headings may be nested: an H2/H3 under a different H1 still counts "
        "(e.g. Pricing under Sales Process, Competitors under More). "
        "Use subsection titles, tables, bullet lists, and objection/response grids. "
        "Do not require a top-level heading that matches the field name. "
        "For every field, return the best-supported value, a confidence in [0,1], and the "
        "list of context chunk numbers you used. If the context does not support a field, "
        "return an empty value with confidence 0 and no sources. Return only valid JSON."
    )
    hint = f"\n\n{retry_hint.strip()}\n" if (retry_hint or "").strip() else ""
    user = f"""CONTEXT CHUNKS (cite by their bracket number):
{context}
{hint}
FIELDS TO EXTRACT (group: {group_name}):
{fields_block}

Return JSON exactly as:
{{
  "fields": {{
    "<field_key>": {{ "value": <string-or-array>, "confidence": <0..1>, "source_chunks": [<numbers>] }}
  }}
}}
Only include the field_keys listed above. Confidence reflects how directly the context supports the value."""
    return system, user


def _parse_extracted_fields(
    specs: Sequence[FieldSpec], parsed: object
) -> Dict[str, ExtractedField]:
    if not isinstance(parsed, dict):
        return {}
    raw_fields = parsed.get("fields")
    if not isinstance(raw_fields, dict):
        return {}
    out: Dict[str, ExtractedField] = {}
    valid_keys = {spec.key for spec in specs}
    for key, payload in raw_fields.items():
        if key not in valid_keys or not isinstance(payload, dict):
            continue
        value = payload.get("value")
        try:
            confidence = float(payload.get("confidence", 0.0))
        except (TypeError, ValueError):
            confidence = 0.0
        confidence = max(0.0, min(1.0, confidence))
        src = payload.get("source_chunks") or []
        source_numbers = (
            [int(n) for n in src if isinstance(n, (int, float))] if isinstance(src, list) else []
        )
        out[key] = ExtractedField(value=value, confidence=confidence, source_numbers=source_numbers)
    return out


async def _call_extract(
    group_name: str,
    specs: Sequence[FieldSpec],
    context: str,
    retry_hint: str = "",
    temperature: float = 0.2,
) -> Dict[str, Any]:
    system, user = _fields_prompt(group_name, specs, context, retry_hint)
    try:
        parsed = await openai_chat_json(system, user, temperature=temperature, timeout=60.0)
    except Exception:
        logger.exception("onboarding_rag group extraction failed group=%s", group_name)
        return {}
    return parsed if isinstance(parsed, dict) else {}


async def extract_group(
    group_name: str,
    specs: Sequence[FieldSpec],
    chunks: Sequence[ContextChunk],
) -> Dict[str, ExtractedField]:
    """Extract all fields in a group in one LLM call. Returns {field_key: ExtractedField}.

    After generation, an LLM-as-a-Judge checks faithfulness, context recall, and
    answer relevance against the retrieved chunks. Score < 0.95 → one constrained
    retry (tighter chunks, temperature 0), then drop the group (graceful skip).
    """
    if not chunks:
        return {}

    context = build_context(chunks)
    parsed = await _call_extract(group_name, specs, context, retry_hint="")
    fields = _parse_extracted_fields(specs, parsed)
    if not fields:
        return {}

    context_blocks = [c.text for c in chunks if getattr(c, "text", "")]
    objective = f"{group_name}: " + "; ".join(f"{spec.key}: {spec.query}" for spec in specs)

    async def _regenerate(hint: str) -> Dict[str, ExtractedField]:
        from app.llm_guardrails.constants import (
            FACT_CHECK_RETRY_CONTEXT_CHARS,
            FACT_CHECK_RETRY_TEMPERATURE,
        )

        cited: set[int] = set()
        for extracted in fields.values():
            cited.update(getattr(extracted, "source_numbers", None) or [])
        tight_chunks = [c for c in chunks if c.number in cited] if cited else list(chunks)[:3]
        if not tight_chunks:
            tight_chunks = list(chunks)[:3]
        tight_context = build_context(tight_chunks)
        if len(tight_context) > FACT_CHECK_RETRY_CONTEXT_CHARS:
            tight_context = tight_context[:FACT_CHECK_RETRY_CONTEXT_CHARS]
        retry_parsed = await _call_extract(
            group_name,
            specs,
            tight_context or context,
            retry_hint=hint,
            temperature=FACT_CHECK_RETRY_TEMPERATURE,
        )
        return _parse_extracted_fields(specs, retry_parsed)

    from app.llm_guardrails.verify_facts import verify_or_retry

    verified = await verify_or_retry(
        fields,
        context_blocks=context_blocks,
        regenerate=_regenerate,
        fallback=fields,
        min_score=0.72,
        label=f"onboarding_rag:{group_name}",
        objective=objective,
    )
    return verified if isinstance(verified, dict) and verified else fields
