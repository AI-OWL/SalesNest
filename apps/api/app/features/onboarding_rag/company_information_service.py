"""
Org-scoped Company Information operations that outlive onboarding: conflict resolution,
field flags and field health. Every function runs in the caller's transaction and takes
organization_id from the authenticated context, never from the request body.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any, Dict, List, Optional

from . import conflict_store, field_flags_store
from .field_meta import record_human_value
from .field_registry import FIELD_BY_KEY, FIELD_SPECS, field_label, freshness_topic
from .freshness_check import FieldFreshnessInput, parse_timestamp, summarize_field_health
from .schemas import (
    CompanyFieldCatalogResponse,
    CompanyFieldOption,
    ConflictCandidate,
    ConflictItem,
    ConflictListResponse,
    FieldFlag,
    FieldFlagListResponse,
    FlagOutdatedRequest,
    FlagOutdatedResponse,
    OrgCompanyHealthResponse,
    OrgFieldHealth,
    ResolveConflictRequest,
    ResolveFlagsRequest,
    ResolveFlagsResponse,
)

FLAG_EVENT = "company_info.field_flagged"

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


class NotFound(Exception):
    pass


class InvalidRequest(Exception):
    pass


def _iso(value: Any) -> Optional[str]:
    if value is None:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)


def _candidates(raw: Any) -> List[ConflictCandidate]:
    out: List[ConflictCandidate] = []
    for item in raw if isinstance(raw, list) else []:
        try:
            out.append(ConflictCandidate(**item))
        except Exception:  # noqa: BLE001
            logger.warning("company_info.invalid_conflict_candidate entry=%r", item)
    return out


def conflict_item(row: Dict[str, Any]) -> ConflictItem:
    return ConflictItem(
        id=str(row["id"]),
        field_key=row["field_key"],
        field_label=field_label(row["field_key"]),
        candidates=_candidates(row.get("candidates")),
        status=row["status"],
        resolved_value=row.get("resolved_value"),
        resolution_source=row.get("resolution_source"),
        resolved_at=_iso(row.get("resolved_at")),
        deferred_at=_iso(row.get("deferred_at")),
        created_at=_iso(row.get("created_at")),
    )


def list_conflicts(db: "Session", organization_id: str) -> ConflictListResponse:
    items = [conflict_item(r) for r in conflict_store.list_org_conflicts(db, organization_id)]
    return ConflictListResponse(
        conflicts=items,
        unresolved_count=sum(1 for c in items if c.status == "unresolved"),
        deferred_count=sum(1 for c in items if c.status == "deferred"),
    )


def _oldest_source_date(candidate: ConflictCandidate) -> Optional[datetime]:
    dates = [parse_timestamp(s.document_date) for s in candidate.sources]
    if not dates or any(d is None for d in dates):
        return None
    return min(d for d in dates if d is not None)


def resolve_conflict(
    db: "Session",
    organization_id: str,
    user_id: str,
    conflict_id: str,
    body: ResolveConflictRequest,
) -> ConflictItem:
    row = conflict_store.lock_org_conflict(db, organization_id, conflict_id)
    if row is None:
        raise NotFound("Conflict not found")
    candidates = _candidates(row.get("candidates"))

    if body.candidate_index is not None:
        if body.candidate_index >= len(candidates):
            raise InvalidRequest("candidate_index is out of range")
        chosen = candidates[body.candidate_index]
        value, source = chosen.value.strip(), "candidate"
        provenance = [s.model_dump() for s in chosen.sources]
        source_date = _oldest_source_date(chosen)
    else:
        value, source = (body.custom_value or "").strip(), "custom"
        provenance = []
        # A value the admin types is as current as a note submitted now.
        source_date = datetime.now(timezone.utc)

    if row["status"] == "resolved" and (row.get("resolved_value") or "").strip() == value:
        return conflict_item(row)

    previous_value = row.get("resolved_value") if row["status"] == "resolved" else None
    conflict_store.mark_resolved(db, conflict_id, value=value, source=source, user_id=user_id)
    conflict_store.apply_resolution_to_map(db, row["session_id"], row["field_key"], value)
    record_human_value(
        db,
        organization_id,
        row["field_key"],
        value_source="conflict_resolution",
        sources=provenance,
        source_document_date=source_date,
        previous_value=previous_value,
        new_value=value,
    )
    logger.info(
        "company_info.conflict_resolved org=%s field=%s source=%s user=%s conflict=%s",
        organization_id,
        row["field_key"],
        source,
        user_id,
        conflict_id,
    )
    updated = conflict_store.lock_org_conflict(db, organization_id, conflict_id)
    return conflict_item(updated or row)


def field_catalog() -> CompanyFieldCatalogResponse:
    return CompanyFieldCatalogResponse(
        fields=[
            CompanyFieldOption(
                field_key=s.key, field_label=field_label(s.key), topic=freshness_topic(s.key)
            )
            for s in FIELD_SPECS
        ]
    )


def require_known_field(field_key: str) -> None:
    if field_key not in FIELD_BY_KEY:
        raise NotFound("Unknown Company Information field")


def field_flag(row: Dict[str, Any]) -> FieldFlag:
    return FieldFlag(
        id=str(row["id"]),
        field_key=row["field_key"],
        field_label=field_label(row["field_key"]),
        reason=row["reason"],
        suggested_correction=row.get("suggested_correction"),
        origin=row["origin"],
        scenario_id=row.get("scenario_id"),
        status=row["status"],
        flagged_by_name=row.get("flagged_by_name"),
        created_at=_iso(row.get("created_at")),
        resolved_at=_iso(row.get("resolved_at")),
        resolution_note=row.get("resolution_note"),
    )


def _notify_admins_of_flag(
    db: "Session",
    organization_id: str,
    flagger_id: str,
    field_key: str,
    actor_full_name: Optional[str],
) -> int:
    """Same recipients and inbox path as drop.flagged_needs_review (Deal Feed moderation)."""
    from uuid import UUID

    from app.features.deal_feed.algorithms import floor_first_name
    from app.features.deal_feed.notifications import FeedNotifier
    from app.features.deal_feed.repository import DealFeedRepository

    notifier = FeedNotifier()
    sent = 0
    for person in DealFeedRepository(db).staff_profiles(UUID(organization_id)):
        if str(person.id) == flagger_id:
            continue
        notifier.deliver(
            person,
            FLAG_EVENT,
            actor_name=floor_first_name(actor_full_name),
            reason_label=field_label(field_key),
            action_url=f"/companydna?flagged={field_key}",
            action_label="Review field",
        )
        sent += 1
    return sent


def flag_field_outdated(
    db: "Session",
    organization_id: str,
    user_id: str,
    actor_full_name: Optional[str],
    field_key: str,
    body: FlagOutdatedRequest,
) -> FlagOutdatedResponse:
    """Record a flag; the field's value is never changed here."""
    require_known_field(field_key)
    field_flags_store.lock_field_flags(db, organization_id, field_key)
    flag_id = field_flags_store.insert_open_flag(
        db,
        organization_id=organization_id,
        field_key=field_key,
        user_id=user_id,
        reason=body.reason,
        suggested_correction=body.suggested_correction,
        origin=body.origin,
        scenario_id=body.scenario_id,
    )
    if flag_id is None:
        existing = field_flags_store.open_flag_for_user(db, organization_id, field_key, user_id)
        if existing is None:
            raise InvalidRequest("Could not record the flag")
        return FlagOutdatedResponse(flag=field_flag(existing), created=False, admins_notified=False)

    field_flags_store.mirror_flag_on_meta(db, organization_id, field_key, user_id)
    first_open = field_flags_store.count_open_flags(db, organization_id, field_key) == 1
    notified = 0
    if first_open:
        notified = _notify_admins_of_flag(db, organization_id, user_id, field_key, actor_full_name)
    logger.info(
        "company_info.field_flagged org=%s field=%s user=%s origin=%s first_open=%s notified=%s",
        organization_id,
        field_key,
        user_id,
        body.origin,
        first_open,
        notified,
    )
    row = field_flags_store.get_flag(db, organization_id, flag_id)
    return FlagOutdatedResponse(
        flag=field_flag(row or {}), created=True, admins_notified=notified > 0
    )


def resolve_field_flags(
    db: "Session",
    organization_id: str,
    user_id: str,
    field_key: str,
    body: ResolveFlagsRequest,
) -> ResolveFlagsResponse:
    require_known_field(field_key)
    field_flags_store.lock_field_flags(db, organization_id, field_key)
    closed = field_flags_store.close_open_flags(
        db,
        organization_id,
        field_key,
        status=body.resolution,
        user_id=user_id,
        note=(body.note or "").strip() or None,
    )
    if closed:
        field_flags_store.mark_meta_admin_confirmed(db, organization_id, field_key)
    logger.info(
        "company_info.field_flags_resolved org=%s field=%s user=%s resolution=%s closed=%s",
        organization_id,
        field_key,
        user_id,
        body.resolution,
        closed,
    )
    return ResolveFlagsResponse(field_key=field_key, closed_flags=closed)


def list_field_flags(
    db: "Session", organization_id: str, field_key: Optional[str] = None
) -> FieldFlagListResponse:
    if field_key:
        require_known_field(field_key)
    rows = field_flags_store.list_flags(db, organization_id, field_key)
    return FieldFlagListResponse(flags=[field_flag(r) for r in rows])


def org_company_health(
    db: "Session", organization_id: str, now: Optional[datetime] = None
) -> OrgCompanyHealthResponse:
    """Post-launch freshness/confidence per field. An open flag always reads as manually flagged."""
    inputs: List[FieldFreshnessInput] = []
    extra: Dict[str, Dict[str, Any]] = {}
    for row in field_flags_store.org_field_meta(db, organization_id):
        key = row["field_key"]
        flagged_at = parse_timestamp(row.get("flagged_outdated_at")) or (
            parse_timestamp(row.get("first_flagged_at")) if row.get("open_flags") else None
        )
        inputs.append(
            FieldFreshnessInput(
                field_key=key,
                topic=row.get("freshness_topic") or freshness_topic(key),
                confidence=float(row.get("confidence_score") or 0.0),
                source_document_date=parse_timestamp(row.get("source_document_date")),
                flagged_outdated_at=flagged_at,
            )
        )
        extra[key] = {
            "value_source": row.get("value_source") or "extraction",
            "open_flags": int(row.get("open_flags") or 0),
            "latest_flag_reason": row.get("latest_reason"),
        }

    summary = summarize_field_health(inputs, now)
    fields: Dict[str, OrgFieldHealth] = {}
    for key, info in summary["fields"].items():
        fields[key] = OrgFieldHealth(
            field_key=key, field_label=field_label(key), **info, **extra[key]
        )

    for row in field_flags_store.open_flags_without_meta(db, organization_id):
        key = row["field_key"]
        fields[key] = OrgFieldHealth(
            field_key=key,
            field_label=field_label(key),
            freshness="manually_flagged",
            confidence=0.0,
            topic=freshness_topic(key),
            value_source="admin_entry",
            open_flags=int(row.get("open_flags") or 0),
            latest_flag_reason=row.get("latest_reason"),
        )

    conflicts = list_conflicts(db, organization_id)
    return OrgCompanyHealthResponse(
        fields=fields,
        fields_evaluated=summary["fields_evaluated"],
        freshness_pct=summary["freshness_pct"],
        confidence_avg=summary["confidence_avg"],
        freshness_counts=summary["freshness_counts"],
        unresolved_conflicts=conflicts.unresolved_count,
        deferred_conflicts=conflicts.deferred_count,
    )


def defer_conflicts(
    db: "Session", organization_id: str, user_id: str, conflict_id: Optional[str] = None
) -> ConflictListResponse:
    """Deferring is explicit and stays visible as a counter; it never fills the field."""
    if conflict_id is not None:
        row = conflict_store.lock_org_conflict(db, organization_id, conflict_id)
        if row is None:
            raise NotFound("Conflict not found")
    count = conflict_store.mark_deferred(db, organization_id, user_id, conflict_id)
    logger.info(
        "company_info.conflicts_deferred org=%s user=%s count=%s scope=%s",
        organization_id,
        user_id,
        count,
        conflict_id or "all",
    )
    return list_conflicts(db, organization_id)
