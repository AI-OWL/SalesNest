"""Bump Company Information field versions only when the value changes."""

from __future__ import annotations

import json
from typing import Any, Optional

from sqlalchemy import text
from sqlalchemy.orm import Session


def _canon(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return " ".join(value.split())
    return json.dumps(value, sort_keys=True, default=str)


def _relation_ready(db: Session, table: str, column: Optional[str] = None) -> bool:
    if column is None:
        row = db.execute(
            text(
                "SELECT 1 FROM information_schema.tables "
                "WHERE table_schema = 'public' AND table_name = :table"
            ),
            {"table": table},
        ).first()
        return row is not None
    row = db.execute(
        text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_schema = 'public' AND table_name = :table AND column_name = :column"
        ),
        {"table": table, "column": column},
    ).first()
    return row is not None


def next_field_version(current: int, old: Any, new: Any) -> int:
    """Same value keeps the version. A real edit increments it."""
    version = int(current or 1)
    if _canon(old) == _canon(new):
        return version
    return version + 1


def block_references_field(
    source_ids: Any,
    source_versions: Any,
    field_key: str,
) -> bool:
    ids = source_ids if isinstance(source_ids, list) else []
    versions = source_versions if isinstance(source_versions, dict) else {}
    return field_key in ids or field_key in versions


def propagate_field_version_bump(db: Session, organization_id: str, field_key: str) -> dict:
    """Mark dependent blocks, modules, and courses needs_review.

    Quiz items leave learner rotation because their block status is needs_review.
    """
    if not _relation_ready(db, "hatch_module_content_blocks", "source_ids"):
        return {"blocks": 0, "modules": 0, "courses": 0}
    block_rows = db.execute(
        text(
            """
            UPDATE hatch_module_content_blocks AS b
            SET status = 'needs_review', updated_at = NOW()
            FROM hatch_modules AS m
            JOIN hatch_courses AS c ON c.id = m.course_id
            WHERE b.module_id = m.id
              AND c.organization_id = CAST(:org AS uuid)
              AND b.status IS DISTINCT FROM 'archived'
              AND (
                COALESCE(b.source_versions, '{}'::jsonb) ? :field_key
                OR COALESCE(b.source_ids, '[]'::jsonb) @> jsonb_build_array(CAST(:field_key AS text))
              )
            RETURNING b.module_id
            """
        ),
        {"org": str(organization_id), "field_key": field_key},
    ).fetchall()
    module_ids = {str(row[0]) for row in block_rows}
    modules = 0
    courses = 0
    if module_ids:
        modules = (
            db.execute(
                text(
                    """
                UPDATE hatch_modules
                SET status = 'needs_review', updated_at = NOW()
                WHERE id::text = ANY(:ids)
                  AND status IS DISTINCT FROM 'needs_review'
                """
                ),
                {"ids": list(module_ids)},
            ).rowcount
            or 0
        )
        courses = (
            db.execute(
                text(
                    """
                UPDATE hatch_courses AS c
                SET status = 'needs_review', updated_at = NOW()
                FROM hatch_modules AS m
                WHERE m.course_id = c.id
                  AND m.id::text = ANY(:ids)
                  AND c.status IS DISTINCT FROM 'archived'
                  AND c.status IS DISTINCT FROM 'needs_review'
                """
                ),
                {"ids": list(module_ids)},
            ).rowcount
            or 0
        )
    return {"blocks": len(block_rows), "modules": modules, "courses": courses}


def bump_field_version(db: Session, organization_id: str, field_key: str) -> Optional[int]:
    if not _relation_ready(db, "company_information_field_meta", "version"):
        return None
    row = db.execute(
        text(
            """
            UPDATE company_information_field_meta
            SET version = version + 1, updated_at = NOW()
            WHERE organization_id = CAST(:org AS uuid)
              AND field_key = :field_key
            RETURNING version
            """
        ),
        {"org": str(organization_id), "field_key": field_key},
    ).first()
    if row is None:
        return None
    propagate_field_version_bump(db, organization_id, field_key)
    return int(row[0])


def note_field_value_change(
    db: Session,
    organization_id: str,
    field_key: str,
    old: Any,
    new: Any,
) -> Optional[int]:
    """Increment and propagate only when the stored value actually changes."""
    if next_field_version(1, old, new) == 1:
        return None
    return bump_field_version(db, organization_id, field_key)
