"""
Persistence for post-launch "outdated" flags (company_information_field_flags) and the
flag mirror on company_information_field_meta. All functions run in the caller's
transaction and are scoped by organization_id.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any, Dict, List, Optional

from sqlalchemy import text

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

_FLAG_COLUMNS = """
    f.id, f.organization_id, f.field_key, f.flagged_by, f.reason, f.suggested_correction,
    f.origin, f.scenario_id, f.status, f.resolved_by, f.resolved_at, f.resolution_note,
    f.created_at, p.full_name AS flagged_by_name
"""


def _row(raw: Any) -> Dict[str, Any]:
    out = dict(raw)
    for key in ("id", "organization_id", "flagged_by", "resolved_by"):
        if out.get(key) is not None:
            out[key] = str(out[key])
    return out


def insert_open_flag(
    db: "Session",
    *,
    organization_id: str,
    field_key: str,
    user_id: str,
    reason: str,
    suggested_correction: Optional[str],
    origin: str,
    scenario_id: Optional[str],
) -> Optional[str]:
    """Insert an open flag; returns its id, or None when this user already has one open."""
    row = db.execute(
        text(
            """
            INSERT INTO company_information_field_flags
                (organization_id, field_key, flagged_by, reason, suggested_correction, origin, scenario_id)
            VALUES (:org, :key, :uid, :reason, :correction, :origin, :scenario)
            ON CONFLICT (organization_id, field_key, flagged_by) WHERE status = 'open' DO NOTHING
            RETURNING id
            """
        ),
        {
            "org": organization_id,
            "key": field_key,
            "uid": user_id,
            "reason": reason,
            "correction": suggested_correction,
            "origin": origin,
            "scenario": scenario_id,
        },
    ).first()
    return str(row[0]) if row else None


def open_flag_for_user(
    db: "Session", organization_id: str, field_key: str, user_id: str
) -> Optional[Dict[str, Any]]:
    row = (
        db.execute(
            text(
                f"""
                SELECT {_FLAG_COLUMNS}
                FROM company_information_field_flags f
                LEFT JOIN profiles p ON p.id = f.flagged_by
                WHERE f.organization_id = :org AND f.field_key = :key
                  AND f.flagged_by = :uid AND f.status = 'open'
                """
            ),
            {"org": organization_id, "key": field_key, "uid": user_id},
        )
        .mappings()
        .first()
    )
    return _row(row) if row else None


def get_flag(db: "Session", organization_id: str, flag_id: str) -> Optional[Dict[str, Any]]:
    row = (
        db.execute(
            text(
                f"""
                SELECT {_FLAG_COLUMNS}
                FROM company_information_field_flags f
                LEFT JOIN profiles p ON p.id = f.flagged_by
                WHERE f.id = CAST(:id AS uuid) AND f.organization_id = :org
                """
            ),
            {"id": flag_id, "org": organization_id},
        )
        .mappings()
        .first()
    )
    return _row(row) if row else None


def count_open_flags(db: "Session", organization_id: str, field_key: str) -> int:
    return int(
        db.execute(
            text(
                """
                SELECT COUNT(*) FROM company_information_field_flags
                WHERE organization_id = :org AND field_key = :key AND status = 'open'
                """
            ),
            {"org": organization_id, "key": field_key},
        ).scalar()
        or 0
    )


def lock_field_flags(db: "Session", organization_id: str, field_key: str) -> None:
    """Serialize concurrent first-flag checks for one field (transaction-scoped advisory lock)."""
    db.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:k))"),
        {"k": f"company_info_flag:{organization_id}:{field_key}"},
    )


def mirror_flag_on_meta(db: "Session", organization_id: str, field_key: str, user_id: str) -> None:
    """Keep the first flagger on the meta row; later flags do not overwrite it."""
    db.execute(
        text(
            """
            UPDATE company_information_field_meta
            SET flagged_outdated_by = :uid, flagged_outdated_at = :now, updated_at = NOW()
            WHERE organization_id = :org AND field_key = :key AND flagged_outdated_at IS NULL
            """
        ),
        {
            "org": organization_id,
            "key": field_key,
            "uid": user_id,
            "now": datetime.now(timezone.utc),
        },
    )


def close_open_flags(
    db: "Session",
    organization_id: str,
    field_key: str,
    *,
    status: str,
    user_id: str,
    note: Optional[str],
) -> int:
    result = db.execute(
        text(
            """
            UPDATE company_information_field_flags
            SET status = :status, resolved_by = :uid, resolved_at = :now,
                resolution_note = :note, updated_at = NOW()
            WHERE organization_id = :org AND field_key = :key AND status = 'open'
            """
        ),
        {
            "org": organization_id,
            "key": field_key,
            "status": status,
            "uid": user_id,
            "now": datetime.now(timezone.utc),
            "note": note,
        },
    )
    return int(getattr(result, "rowcount", 0) or 0)


def mark_meta_admin_confirmed(db: "Session", organization_id: str, field_key: str) -> None:
    """An admin confirming or correcting a field makes it current as of now."""
    db.execute(
        text(
            """
            UPDATE company_information_field_meta
            SET flagged_outdated_by = NULL, flagged_outdated_at = NULL,
                value_source = 'admin_entry', source_document_date = :now,
                confidence_score = 1.0, updated_at = NOW()
            WHERE organization_id = :org AND field_key = :key
            """
        ),
        {"org": organization_id, "key": field_key, "now": datetime.now(timezone.utc)},
    )


def list_flags(
    db: "Session", organization_id: str, field_key: Optional[str] = None, limit: int = 100
) -> List[Dict[str, Any]]:
    params: Dict[str, Any] = {"org": organization_id, "limit": limit}
    scope = ""
    if field_key:
        scope = "AND f.field_key = :key"
        params["key"] = field_key
    rows = db.execute(
        text(
            f"""
            SELECT {_FLAG_COLUMNS}
            FROM company_information_field_flags f
            LEFT JOIN profiles p ON p.id = f.flagged_by
            WHERE f.organization_id = :org {scope}
            ORDER BY (f.status = 'open') DESC, f.created_at DESC
            LIMIT :limit
            """
        ),
        params,
    ).mappings()
    return [_row(r) for r in rows]


def org_field_meta(db: "Session", organization_id: str) -> List[Dict[str, Any]]:
    rows = db.execute(
        text(
            """
            SELECT m.field_key, m.freshness_topic, m.source_document_date, m.confidence_score,
                   m.value_source, m.flagged_outdated_at,
                   COALESCE(o.open_flags, 0) AS open_flags, o.latest_reason, o.first_flagged_at
            FROM company_information_field_meta m
            LEFT JOIN (
                SELECT field_key, COUNT(*) AS open_flags, MIN(created_at) AS first_flagged_at,
                       (ARRAY_AGG(reason ORDER BY created_at DESC))[1] AS latest_reason
                FROM company_information_field_flags
                WHERE organization_id = :org AND status = 'open'
                GROUP BY field_key
            ) o ON o.field_key = m.field_key
            WHERE m.organization_id = :org
            """
        ),
        {"org": organization_id},
    ).mappings()
    return [dict(r) for r in rows]


def open_flags_without_meta(db: "Session", organization_id: str) -> List[Dict[str, Any]]:
    """Fields flagged by people but never extracted (e.g. typed in by an admin)."""
    rows = db.execute(
        text(
            """
            SELECT f.field_key, COUNT(*) AS open_flags, MIN(f.created_at) AS first_flagged_at,
                   (ARRAY_AGG(f.reason ORDER BY f.created_at DESC))[1] AS latest_reason
            FROM company_information_field_flags f
            LEFT JOIN company_information_field_meta m
              ON m.organization_id = f.organization_id AND m.field_key = f.field_key
            WHERE f.organization_id = :org AND f.status = 'open' AND m.id IS NULL
            GROUP BY f.field_key
            """
        ),
        {"org": organization_id},
    ).mappings()
    return [dict(r) for r in rows]
