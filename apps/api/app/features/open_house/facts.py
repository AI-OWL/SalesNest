"""Fact rows as the UI must show them. Missing data stays visible."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from app.features.provenance.grounding import NOT_VERIFIED

from .catalog import CANONICAL_FIELDS


@dataclass(frozen=True)
class PresentedField:
    field_group: str
    field_key: str
    label: str
    value: str
    source: str
    verified_at: datetime | None
    visibility: str
    source_detail: str | None = None


def _row_value(row: Any) -> str:
    if row is None:
        return NOT_VERIFIED
    source = getattr(row, "source", None)
    raw = getattr(row, "field_value", None)
    if source == "not_verified" or raw is None or not str(raw).strip():
        return NOT_VERIFIED
    return str(raw).strip()


def present_fields(rows: list[Any]) -> list[PresentedField]:
    indexed = {(row.field_group, row.field_key): row for row in rows}
    presented: list[PresentedField] = []
    seen: set[tuple[str, str]] = set()
    for group, key, label in CANONICAL_FIELDS:
        row = indexed.get((group, key))
        presented.append(
            PresentedField(
                field_group=group,
                field_key=key,
                label=label,
                value=_row_value(row),
                source=(
                    getattr(row, "source", "not_verified") if row is not None else "not_verified"
                ),
                verified_at=getattr(row, "verified_at", None) if row is not None else None,
                visibility=(
                    getattr(row, "visibility", "brief_visible")
                    if row is not None
                    else "brief_visible"
                ),
                source_detail=getattr(row, "source_detail", None) if row is not None else None,
            )
        )
        seen.add((group, key))
    for row in rows:
        identity = (row.field_group, row.field_key)
        if identity in seen:
            continue
        label = str(row.field_key).replace("_", " ").strip().title()
        presented.append(
            PresentedField(
                field_group=row.field_group,
                field_key=row.field_key,
                label=label,
                value=_row_value(row),
                source=row.source,
                verified_at=row.verified_at,
                visibility=row.visibility,
                source_detail=getattr(row, "source_detail", None),
            )
        )
    return presented


def brief_input_facts(rows: list[Any]) -> list[dict[str, str]]:
    """Facts the brief writer may see. Unverified and internal notes stay out."""
    allowed = []
    for row in rows:
        if getattr(row, "visibility", "brief_visible") != "brief_visible":
            continue
        if getattr(row, "source", "") == "not_verified":
            continue
        value = _row_value(row)
        if value == NOT_VERIFIED:
            continue
        allowed.append(
            {
                "field_group": row.field_group,
                "field_key": row.field_key,
                "field_value": value,
                "source": row.source,
            }
        )
    return allowed


def questions_to_verify(rows: list[Any]) -> list[str]:
    presented = present_fields(rows)
    questions = []
    for field in presented:
        if field.visibility == "internal_only":
            continue
        if field.value == NOT_VERIFIED:
            questions.append(field.label)
    return questions


def freeze_facts(rows: list[Any]) -> list[dict[str, Any]]:
    frozen = []
    for row in rows:
        frozen.append(
            {
                "field_group": row.field_group,
                "field_key": row.field_key,
                "field_value": row.field_value,
                "source": row.source,
                "visibility": row.visibility,
                "verified_at": row.verified_at.isoformat() if row.verified_at else None,
            }
        )
    return frozen
