"""Session completeness and the single next-best input. A static table, not a model call."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.features.open_house.catalog import CANONICAL_FIELDS
from app.features.provenance.grounding import NOT_VERIFIED


@dataclass(frozen=True)
class Nudge:
    message: str
    pct: float
    action: str


# Ordered by how many canonical facts one input of that kind usually fills.
# (action, fields it typically fills, prompt)
_WEIGHTS: tuple[tuple[str, tuple[str, ...], str], ...] = (
    (
        "mls_id",
        ("mls_id",),
        "Next: add the MLS number so the listing status can be checked against the feed",
    ),
    (
        "url",
        (
            "list_price",
            "beds",
            "baths",
            "sqft",
            "year_built",
            "property_type",
            "garage",
            "lot_size",
        ),
        "Next: add a listing website URL — it fills property facts and buyer language fastest",
    ),
    (
        "file",
        ("roof_age", "hoa_fee", "year_built", "garage"),
        "Next: upload the flyer or disclosure PDF to fill condition and cost details",
    ),
    (
        "text",
        ("school_district", "lot_size"),
        "Next: add area notes such as the school district and lot size, with where you got them",
    ),
)


def _filled(rows: list[Any]) -> set[str]:
    out: set[str] = set()
    for row in rows:
        value = getattr(row, "field_value", None)
        if getattr(row, "source", "") == "not_verified" or value is None:
            continue
        text = str(value).strip()
        if text and text != NOT_VERIFIED:
            out.add(str(row.field_key))
    return out


def completeness(rows: list[Any]) -> float:
    keys = [key for _group, key, _label in CANONICAL_FIELDS]
    filled = _filled(rows)
    return round(sum(1 for key in keys if key in filled) / len(keys), 2)


def compute_nudge(rows: list[Any], *, inputs_seen: set[str]) -> Nudge | None:
    """Pick the action that would fill the most missing fields. None once every field is filled."""
    pct = completeness(rows)
    if pct >= 1.0:
        return None
    filled = _filled(rows)
    best: tuple[int, str, str] | None = None
    for action, fields, prompt in _WEIGHTS:
        if action in inputs_seen and action != "text":
            continue
        gain = sum(1 for key in fields if key not in filled)
        if action == "mls_id" and gain:
            gain += 10
        if gain and (best is None or gain > best[0]):
            best = (gain, action, prompt)
    if best is None:
        return Nudge(
            message="Next: add details for the fields still marked Not verified",
            pct=pct,
            action="text",
        )
    return Nudge(message=best[2], pct=pct, action=best[1])
