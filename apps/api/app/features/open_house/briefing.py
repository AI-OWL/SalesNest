"""Grounded brief text. The narrative is optional. The facts are not."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Awaitable, Callable

from app.features.provenance.grounding import NOT_VERIFIED, claim_problems, protected_trait_problems

from .facts import brief_input_facts, questions_to_verify

SAFE_BUYER_NEEDS = (
    "Connect verified features to a functional use, such as single-level living, "
    "a dedicated work space, or a low-maintenance yard, only when those features are in the verified facts."
)

Llm = Callable[..., Awaitable[dict[str, Any]]]


@dataclass(frozen=True)
class BriefDraft:
    property_overview: str
    area_overview: str
    buyer_needs: str
    questions_to_verify: list[str]
    grounded: bool


def _sourced_values(rows: list[Any]) -> list[str]:
    return [item["field_value"] for item in brief_input_facts(rows)]


def _lines_for(rows: list[Any], group: str) -> str:
    parts = []
    for item in brief_input_facts(rows):
        if item["field_group"] == group:
            label = item["field_key"].replace("_", " ")
            parts.append(f"{label}: {item['field_value']}.")
    return " ".join(parts)


def template_brief(rows: list[Any]) -> BriefDraft:
    questions = questions_to_verify(rows)
    property_text = _lines_for(rows, "property") or _lines_for(rows, "identity")
    if not property_text:
        property_text = "No verified property facts are on file."
    identity = _lines_for(rows, "identity")
    if identity and identity not in property_text:
        property_text = f"{identity} {property_text}".strip()
    area = _lines_for(rows, "area") or "No verified area facts are on file."
    return BriefDraft(
        property_overview=property_text,
        area_overview=area,
        buyer_needs=SAFE_BUYER_NEEDS,
        questions_to_verify=questions,
        grounded=True,
    )


def draft_problems(draft: BriefDraft, rows: list[Any]) -> list[str]:
    values = _sourced_values(rows)
    narrative = "\n".join([draft.property_overview, draft.area_overview, draft.buyer_needs])
    problems = claim_problems(narrative, values)
    problems.extend(protected_trait_problems(draft.buyer_needs))
    return problems


def _from_payload(payload: dict[str, Any], questions: list[str]) -> BriefDraft:
    return BriefDraft(
        property_overview=str(payload.get("property_overview") or "").strip(),
        area_overview=str(payload.get("area_overview") or "").strip(),
        buyer_needs=str(payload.get("buyer_needs") or "").strip(),
        questions_to_verify=questions,
        grounded=True,
    )


async def compose_brief(rows: list[Any], llm: Llm | None = None) -> BriefDraft:
    """Try the model once, retry once, then ship the plain fact list."""
    questions = questions_to_verify(rows)
    fallback = template_brief(rows)
    if llm is None:
        return fallback

    problems: list[str] = []
    for _ in range(2):
        try:
            payload = await llm(brief_input_facts(rows), questions, problems)
        except Exception:
            return fallback
        if not isinstance(payload, dict):
            return fallback
        candidate = _from_payload(payload, questions)
        if not candidate.property_overview or not candidate.buyer_needs:
            problems = ["empty narrative"]
            continue
        problems = draft_problems(candidate, rows)
        if not problems:
            return candidate
    return fallback


def snapshot_value_list(snapshot: list[dict[str, Any]]) -> list[str]:
    values = []
    for row in snapshot:
        if row.get("source") == "not_verified":
            continue
        if row.get("visibility") == "internal_only":
            continue
        raw = row.get("field_value")
        if raw and str(raw).strip() and str(raw).strip() != NOT_VERIFIED:
            values.append(str(raw).strip())
    return values
