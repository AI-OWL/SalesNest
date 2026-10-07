"""
Persistence for cross-document conflicts (company_information_conflicts).

Rows are keyed by (session_id, field_key) so they exist before the organization does;
organization_id is attached at complete-team. Only humans move a row to resolved or
deferred. Re-extraction may reopen a row, but only when the competing values change.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any, Dict, Iterable, List, Optional

from sqlalchemy import text

from .conflict_check import candidate_value_set

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

_COLUMNS = """
    id, session_id, organization_id, field_key, candidates, status, resolution_source,
    resolved_value, resolved_by, resolved_at, deferred_by, deferred_at, created_at, updated_at
"""


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _row(raw: Any) -> Dict[str, Any]:
    out = dict(raw)
    if isinstance(out.get("candidates"), str):
        try:
            out["candidates"] = json.loads(out["candidates"])
        except ValueError:
            out["candidates"] = []
    for key in ("id", "organization_id", "resolved_by", "deferred_by"):
        if out.get(key) is not None:
            out[key] = str(out[key])
    return out


@dataclass
class SyncPlan:
    insert: List[str] = field(default_factory=list)
    refresh: List[str] = field(default_factory=list)  # same values: keep the human's status
    reopen: List[str] = field(default_factory=list)  # new values: ask again
    delete: List[str] = field(default_factory=list)  # row ids no longer conflicting
    resolved_values: Dict[str, str] = field(default_factory=dict)


def plan_conflict_sync(
    existing: Dict[str, Dict[str, Any]],
    detected: Dict[str, List[dict]],
    evaluated_keys: Iterable[str],
) -> SyncPlan:
    """Pure decision step for sync_session_conflicts.

    - new conflict -> unresolved row
    - same competing values as before -> keep resolved/deferred as the human left it
    - different competing values -> reopen as unresolved
    - no longer conflicting -> drop unresolved/deferred rows; resolved rows are kept
    resolved_values covers every resolved row that was not reopened, so callers keep the
    human's value in place of whatever extraction produced this time.
    """
    plan = SyncPlan()
    evaluated = set(evaluated_keys) | set(detected)
    for key, candidates in detected.items():
        row = existing.get(key)
        if row is None:
            plan.insert.append(key)
        elif candidate_value_set(row.get("candidates") or []) == candidate_value_set(candidates):
            plan.refresh.append(key)
        else:
            plan.reopen.append(key)
    for key, row in existing.items():
        if (
            key in evaluated
            and key not in detected
            and row.get("status") in ("unresolved", "deferred")
        ):
            plan.delete.append(str(row["id"]))
        if row.get("status") == "resolved" and row.get("resolved_value") and key not in plan.reopen:
            plan.resolved_values[key] = row["resolved_value"]
    return plan


def sync_session_conflicts(
    db: "Session",
    session_id: str,
    detected: Dict[str, List[dict]],
    evaluated_keys: Iterable[str],
    organization_id: Optional[str] = None,
) -> Dict[str, str]:
    """Reconcile this run's detections with stored rows. Returns {field_key: resolved_value}."""
    existing = {
        r["field_key"]: _row(r)
        for r in db.execute(
            text(
                f"SELECT {_COLUMNS} FROM company_information_conflicts WHERE session_id = :sid FOR UPDATE"
            ),
            {"sid": session_id},
        ).mappings()
    }
    plan = plan_conflict_sync(existing, detected, evaluated_keys)

    for key in plan.insert:
        db.execute(
            text(
                """
                INSERT INTO company_information_conflicts
                    (session_id, organization_id, field_key, candidates, status)
                VALUES (:sid, :org, :key, CAST(:cands AS jsonb), 'unresolved')
                ON CONFLICT (session_id, field_key) DO NOTHING
                """
            ),
            {
                "sid": session_id,
                "org": organization_id,
                "key": key,
                "cands": json.dumps(detected[key], default=str),
            },
        )
    for key in plan.refresh:
        db.execute(
            text(
                """
                UPDATE company_information_conflicts
                SET candidates = CAST(:cands AS jsonb),
                    organization_id = COALESCE(organization_id, :org),
                    updated_at = NOW()
                WHERE id = :id
                """
            ),
            {
                "id": existing[key]["id"],
                "cands": json.dumps(detected[key], default=str),
                "org": organization_id,
            },
        )
    for key in plan.reopen:
        db.execute(
            text(
                """
                UPDATE company_information_conflicts
                SET candidates = CAST(:cands AS jsonb), status = 'unresolved',
                    resolution_source = NULL, resolved_value = NULL, resolved_by = NULL,
                    resolved_at = NULL, deferred_by = NULL, deferred_at = NULL,
                    organization_id = COALESCE(organization_id, :org), updated_at = NOW()
                WHERE id = :id
                """
            ),
            {
                "id": existing[key]["id"],
                "cands": json.dumps(detected[key], default=str),
                "org": organization_id,
            },
        )
    for row_id in plan.delete:
        db.execute(text("DELETE FROM company_information_conflicts WHERE id = :id"), {"id": row_id})
    return plan.resolved_values


def bind_session_to_org(db: "Session", session_id: str, organization_id: str) -> int:
    result = db.execute(
        text(
            """
            UPDATE company_information_conflicts
            SET organization_id = :org, updated_at = NOW()
            WHERE session_id = :sid AND organization_id IS NULL
            """
        ),
        {"sid": session_id, "org": organization_id},
    )
    return int(getattr(result, "rowcount", 0) or 0)


def list_org_conflicts(db: "Session", organization_id: str) -> List[Dict[str, Any]]:
    rows = db.execute(
        text(
            f"""
            SELECT {_COLUMNS} FROM company_information_conflicts
            WHERE organization_id = :org
            ORDER BY (status = 'resolved'), created_at, field_key
            """
        ),
        {"org": organization_id},
    ).mappings()
    return [_row(r) for r in rows]


def lock_org_conflict(
    db: "Session", organization_id: str, conflict_id: str
) -> Optional[Dict[str, Any]]:
    """Org-scoped fetch; a row from another org reads as missing."""
    row = (
        db.execute(
            text(
                f"""
                SELECT {_COLUMNS} FROM company_information_conflicts
                WHERE id = CAST(:id AS uuid) AND organization_id = :org
                FOR UPDATE
                """
            ),
            {"id": conflict_id, "org": organization_id},
        )
        .mappings()
        .first()
    )
    return _row(row) if row else None


def mark_resolved(
    db: "Session",
    conflict_id: str,
    *,
    value: str,
    source: str,
    user_id: str,
) -> None:
    db.execute(
        text(
            """
            UPDATE company_information_conflicts
            SET status = 'resolved', resolved_value = :value, resolution_source = :source,
                resolved_by = :uid, resolved_at = :now, updated_at = NOW()
            WHERE id = CAST(:id AS uuid)
            """
        ),
        {"id": conflict_id, "value": value, "source": source, "uid": user_id, "now": _now()},
    )


def mark_deferred(
    db: "Session", organization_id: str, user_id: str, conflict_id: Optional[str] = None
) -> int:
    """Defer one unresolved conflict, or every unresolved conflict for the org."""
    params: Dict[str, Any] = {"org": organization_id, "uid": user_id, "now": _now()}
    scope = ""
    if conflict_id:
        scope = "AND id = CAST(:id AS uuid)"
        params["id"] = conflict_id
    result = db.execute(
        text(
            f"""
            UPDATE company_information_conflicts
            SET status = 'deferred', deferred_by = :uid, deferred_at = :now, updated_at = NOW()
            WHERE organization_id = :org AND status = 'unresolved' {scope}
            """
        ),
        params,
    )
    return int(getattr(result, "rowcount", 0) or 0)


def apply_resolution_to_map(db: "Session", session_id: str, field_key: str, value: str) -> None:
    """Keep the session AutofillMap consistent with the human's decision."""
    patch = _resolution_patch(value)
    db.execute(
        text(
            """
            UPDATE onboarding_rag_autofill_maps
            SET fields = jsonb_set(
                    fields, ARRAY[CAST(:key AS text)],
                    (fields -> CAST(:key AS text)) || CAST(:patch AS jsonb)
                ),
                updated_at = NOW()
            WHERE session_id = :sid AND fields -> CAST(:key AS text) IS NOT NULL
            """
        ),
        {"sid": session_id, "key": field_key, "patch": json.dumps(patch)},
    )


def _resolution_patch(value: str) -> Dict[str, Any]:
    # Confidence 1.0: the value is human-confirmed, not a model estimate.
    return {
        "value": value,
        "autofill": "auto_apply",
        "confidence": 1.0,
        "conflict_candidates": [],
        "human_resolved": True,
    }


def human_resolved_field(payload: Dict[str, Any], value: str) -> Dict[str, Any]:
    return {**payload, **_resolution_patch(value)}
