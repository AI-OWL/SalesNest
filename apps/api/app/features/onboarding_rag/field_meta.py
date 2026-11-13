"""
Org-scoped Company Information field metadata (company_information_field_meta).

Copied from the session AutofillMap once an organization exists (complete-team, or a
re-ingest after onboarding). Re-extraction refreshes provenance but never clears a
human flag: flagged_outdated_* are only changed by the flag/resolve flow.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy import text

from .field_registry import FIELD_BY_KEY, freshness_topic
from .freshness_check import parse_timestamp

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

_UPSERT_SQL = text(
    """
    INSERT INTO company_information_field_meta
        (organization_id, field_key, freshness_topic, source_document_date, extracted_at,
         confidence_score, value_source, sources, rag_session_id, updated_at)
    VALUES
        (:org_id, :field_key, :topic, :source_document_date, :extracted_at,
         :confidence, 'extraction', CAST(:sources AS jsonb), :rag_session_id, NOW())
    ON CONFLICT (organization_id, field_key) DO UPDATE SET
        freshness_topic = EXCLUDED.freshness_topic,
        source_document_date = EXCLUDED.source_document_date,
        extracted_at = EXCLUDED.extracted_at,
        confidence_score = EXCLUDED.confidence_score,
        value_source = EXCLUDED.value_source,
        sources = EXCLUDED.sources,
        rag_session_id = EXCLUDED.rag_session_id,
        updated_at = NOW()
    WHERE company_information_field_meta.value_source = 'extraction'
    """
)


def _row_params(
    organization_id: UUID, field_key: str, payload: Dict[str, Any], rag_session_id: Optional[str]
) -> Optional[Dict[str, Any]]:
    if field_key not in FIELD_BY_KEY or not isinstance(payload, dict):
        return None
    if payload.get("human_resolved"):
        return None
    value = payload.get("value")
    if value is None or (isinstance(value, (str, list)) and not value):
        return None
    try:
        confidence = max(0.0, min(1.0, float(payload.get("confidence") or 0.0)))
    except (TypeError, ValueError):
        confidence = 0.0
    extracted_at = parse_timestamp(payload.get("extracted_at")) or datetime.now(timezone.utc)
    sources = payload.get("sources") if isinstance(payload.get("sources"), list) else []
    return {
        "org_id": str(organization_id),
        "field_key": field_key,
        "topic": freshness_topic(field_key),
        "source_document_date": parse_timestamp(payload.get("source_document_date")),
        "extracted_at": extracted_at,
        "confidence": confidence,
        "sources": json.dumps(sources, default=str),
        "rag_session_id": rag_session_id,
    }


def upsert_org_field_meta(
    db: "Session",
    organization_id: UUID,
    fields: Dict[str, Any],
    rag_session_id: Optional[str] = None,
) -> int:
    """Write metadata for every extracted field in the caller's transaction.

    Admin-entered / conflict-resolved rows are left untouched (WHERE value_source =
    'extraction'), so a later extraction cannot overwrite a human-confirmed value's
    provenance. Returns the number of field rows attempted.
    """
    rows: List[Dict[str, Any]] = []
    for key, payload in (fields or {}).items():
        params = _row_params(organization_id, key, payload, rag_session_id)
        if params:
            rows.append(params)
    if rows:
        db.execute(_UPSERT_SQL, rows)
    return len(rows)


_HUMAN_UPSERT_SQL = text(
    """
    INSERT INTO company_information_field_meta
        (organization_id, field_key, freshness_topic, source_document_date, extracted_at,
         confidence_score, value_source, sources, updated_at)
    VALUES
        (:org_id, :field_key, :topic, :source_document_date, :recorded_at,
         1.0, :value_source, CAST(:sources AS jsonb), NOW())
    ON CONFLICT (organization_id, field_key) DO UPDATE SET
        freshness_topic = EXCLUDED.freshness_topic,
        source_document_date = EXCLUDED.source_document_date,
        extracted_at = EXCLUDED.extracted_at,
        confidence_score = EXCLUDED.confidence_score,
        value_source = EXCLUDED.value_source,
        sources = EXCLUDED.sources,
        updated_at = NOW()
    """
)


def record_human_value(
    db: "Session",
    organization_id: str,
    field_key: str,
    *,
    value_source: str,
    sources: List[Dict[str, Any]],
    source_document_date: Optional[datetime],
    previous_value: Any = None,
    new_value: Any = None,
) -> None:
    """A human decision always replaces extraction provenance; flags are left alone."""
    if field_key not in FIELD_BY_KEY:
        return
    db.execute(
        _HUMAN_UPSERT_SQL,
        {
            "org_id": str(organization_id),
            "field_key": field_key,
            "topic": freshness_topic(field_key),
            "source_document_date": source_document_date,
            "recorded_at": datetime.now(timezone.utc),
            "value_source": value_source,
            "sources": json.dumps(sources, default=str),
        },
    )
    if new_value is not None:
        from app.features.onboarding_rag.field_version import note_field_value_change

        note_field_value_change(db, organization_id, field_key, previous_value, new_value)


def persist_org_field_meta(
    organization_id: str, fields: Dict[str, Any], rag_session_id: Optional[str] = None
) -> int:
    """Standalone-transaction variant for the background ingestion job."""
    from app.core.database import get_db_session

    try:
        org_uuid = UUID(str(organization_id))
    except ValueError:
        logger.warning("onboarding.field_meta_invalid_org org=%s", organization_id)
        return 0
    with get_db_session() as db:
        return upsert_org_field_meta(db, org_uuid, fields, rag_session_id)
