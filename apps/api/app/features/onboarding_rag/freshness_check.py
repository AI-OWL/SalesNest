"""
Deterministic freshness signal for Company Information fields (no LLM involved).

A field's reference date is the date of the source document it was extracted from.
Fields whose source date is unknown are reported as UNKNOWN_AGE rather than fresh, and
a human "flag as outdated" always wins over the computed age.

Freshness and confidence are warnings only; they never gate onboarding progress
(completeness >= 80% remains the single gate, see gap_check.DNA_COMPLETENESS_THRESHOLD).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, Iterable, List, Mapping, Optional

from .field_registry import FreshnessTopic, freshness_topic

STALENESS_THRESHOLDS_DAYS: Dict[str, int] = {
    "pricing": 180,
    "objections": 270,
    "competitors": 270,
    "sales_process": 365,
    "team_and_training": 365,
    "company": 540,
}
DEFAULT_STALENESS_DAYS = 365


class FreshnessFlag(str, Enum):
    FRESH = "fresh"
    UNKNOWN_AGE = "unknown_age"
    LIKELY_STALE = "likely_stale"
    MANUALLY_FLAGGED = "manually_flagged"


@dataclass(frozen=True)
class FieldFreshnessInput:
    field_key: str
    topic: FreshnessTopic
    confidence: float
    source_document_date: Optional[datetime] = None
    flagged_outdated_at: Optional[datetime] = None


def threshold_days(topic: str) -> int:
    return STALENESS_THRESHOLDS_DAYS.get(topic, DEFAULT_STALENESS_DAYS)


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def parse_timestamp(value: Any) -> Optional[datetime]:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return _aware(value)
    if isinstance(value, str):
        try:
            return _aware(datetime.fromisoformat(value.replace("Z", "+00:00")))
        except ValueError:
            return None
    return None


def compute_freshness_flag(
    field: FieldFreshnessInput, now: Optional[datetime] = None
) -> FreshnessFlag:
    if field.flagged_outdated_at is not None:
        return FreshnessFlag.MANUALLY_FLAGGED
    if field.source_document_date is None:
        return FreshnessFlag.UNKNOWN_AGE
    current = _aware(now) if now is not None else datetime.now(timezone.utc)
    age_days = (current - _aware(field.source_document_date)).days
    if age_days > threshold_days(field.topic):
        return FreshnessFlag.LIKELY_STALE
    return FreshnessFlag.FRESH


def freshness_input_from_autofill(
    field_key: str, payload: Mapping[str, Any]
) -> FieldFreshnessInput:
    try:
        confidence = float(payload.get("confidence") or 0.0)
    except (TypeError, ValueError):
        confidence = 0.0
    return FieldFreshnessInput(
        field_key=field_key,
        topic=freshness_topic(field_key),
        confidence=max(0.0, min(1.0, confidence)),
        source_document_date=parse_timestamp(payload.get("source_document_date")),
        flagged_outdated_at=parse_timestamp(payload.get("flagged_outdated_at")),
    )


def summarize_field_health(
    fields: Iterable[FieldFreshnessInput], now: Optional[datetime] = None
) -> Dict[str, Any]:
    """Freshness % and mean confidence over the fields that actually have a value.

    Percentages are None (not 0) when no fields were extracted, so an empty profile is
    not reported as "0% fresh".
    """
    items: List[FieldFreshnessInput] = list(fields)
    counts = {flag.value: 0 for flag in FreshnessFlag}
    per_field: Dict[str, Dict[str, Any]] = {}
    for item in items:
        flag = compute_freshness_flag(item, now)
        counts[flag.value] += 1
        per_field[item.field_key] = {
            "freshness": flag.value,
            "confidence": round(item.confidence, 3),
            "topic": item.topic,
            "source_document_date": (
                item.source_document_date.isoformat() if item.source_document_date else None
            ),
        }
    total = len(items)
    return {
        "fields_evaluated": total,
        "freshness_pct": (
            round(counts[FreshnessFlag.FRESH.value] / total * 100) if total else None
        ),
        "confidence_avg": (
            round(sum(i.confidence for i in items) / total * 100) if total else None
        ),
        "freshness_counts": counts,
        "fields": per_field,
    }
