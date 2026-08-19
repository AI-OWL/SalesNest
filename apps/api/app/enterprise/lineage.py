"""Append-only lineage: generated artifacts → source document version.

Courses, video scripts, and roleplay prompts each get an immutable row pointing at
the Company DNA / uploaded document hash that was current at generation time.
"""

from __future__ import annotations

import hashlib
import json
import logging
from typing import Any, Optional, Sequence
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

ARTIFACT_COURSE = "course"
ARTIFACT_VIDEO_SCRIPT = "video_script"
ARTIFACT_ROLEPLAY_PROMPT = "roleplay_prompt"


def fingerprint_payload(payload: Any) -> str:
    """Stable SHA-256 of a JSON-able snapshot (sorted keys)."""
    blob = json.dumps(_jsonable(payload), ensure_ascii=False, sort_keys=True, default=str)
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def _jsonable(value: Any) -> Any:
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, dict):
        return {str(k): _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_jsonable(v) for v in value]
    if hasattr(value, "hex"):
        return str(value)
    return str(value)


def dna_source_snapshot(dna: Any) -> dict[str, Any]:
    """Minimal frozen view of Company DNA used as a source document."""
    if dna is None:
        return {}
    if isinstance(dna, dict):
        data = dna
    else:
        data = {
            "id": str(getattr(dna, "id", "") or ""),
            "organization_id": str(getattr(dna, "organization_id", "") or ""),
            "company_name": getattr(dna, "company_name", None),
            "source_files": getattr(dna, "source_files", None),
            "product_description": getattr(dna, "product_description", None),
            "icp_profile": getattr(dna, "icp_profile", None),
            "updated_at": str(getattr(dna, "updated_at", "") or ""),
            "dna_built_at": str(getattr(dna, "dna_built_at", "") or ""),
        }
    files = data.get("source_files") or []
    return {
        "kind": "company_dna",
        "company_name": data.get("company_name"),
        "source_files": files,
        "product_description": (data.get("product_description") or "")[:2000],
        "updated_at": data.get("updated_at"),
        "dna_built_at": data.get("dna_built_at"),
    }


def record_generated_artifact(
    db: Session,
    *,
    organization_id: UUID | str,
    artifact_kind: str,
    artifact_id: UUID | str,
    source_kind: str = "company_dna",
    source_key: str = "company_dna",
    snapshot: Optional[dict[str, Any]] = None,
    extra_hashes: Optional[Sequence[str]] = None,
) -> Optional[str]:
    """Insert (or reuse) a source version, then append an immutable lineage row.

    Returns the lineage row id as a string, or None if the write was skipped.
    """
    oid = str(organization_id)
    aid = str(artifact_id)
    snap = dict(snapshot or {})
    if extra_hashes:
        snap["content_hashes"] = list(extra_hashes)
    content_hash = fingerprint_payload(snap) if snap else fingerprint_payload({"artifact_id": aid})
    filename = None
    files = snap.get("source_files")
    if isinstance(files, list) and files:
        first = files[0]
        if isinstance(first, dict):
            filename = first.get("filename") or first.get("name")
        elif first:
            filename = str(first)

    try:
        nested = db.begin_nested()
        try:
            version_id, version_no = _upsert_source_version(
                db,
                organization_id=oid,
                source_kind=source_kind,
                source_key=source_key,
                content_hash=content_hash,
                filename=filename,
                metadata=snap,
            )
            row = db.execute(
                text(
                    """
                    INSERT INTO generated_artifact_lineage
                        (organization_id, artifact_kind, artifact_id, source_version_id,
                         source_hash, source_version, snapshot)
                    VALUES
                        (CAST(:oid AS uuid), :kind, CAST(:aid AS uuid), CAST(:vid AS uuid),
                         :hash, :ver, CAST(:snap AS jsonb))
                    RETURNING id
                    """
                ),
                {
                    "oid": oid,
                    "kind": artifact_kind,
                    "aid": aid,
                    "vid": version_id,
                    "hash": content_hash,
                    "ver": version_no,
                    "snap": json.dumps(snap, default=str),
                },
            )
            new_id = row.scalar()
            nested.commit()
            return str(new_id) if new_id else None
        except Exception:
            nested.rollback()
            raise
    except Exception:
        logger.warning(
            "artifact lineage skipped kind=%s artifact=%s", artifact_kind, aid, exc_info=True
        )
        return None


def _upsert_source_version(
    db: Session,
    *,
    organization_id: str,
    source_kind: str,
    source_key: str,
    content_hash: str,
    filename: Optional[str],
    metadata: dict[str, Any],
) -> tuple[str, int]:
    existing = db.execute(
        text(
            """
            SELECT id, version FROM source_document_versions
             WHERE organization_id = CAST(:oid AS uuid)
               AND source_kind = :kind
               AND source_key = :skey
               AND content_hash = :hash
             ORDER BY version DESC
             LIMIT 1
            """
        ),
        {"oid": organization_id, "kind": source_kind, "skey": source_key, "hash": content_hash},
    ).first()
    if existing:
        return str(existing[0]), int(existing[1])

    max_ver = db.execute(
        text(
            """
            SELECT COALESCE(MAX(version), 0) FROM source_document_versions
             WHERE organization_id = CAST(:oid AS uuid)
               AND source_kind = :kind
               AND source_key = :skey
            """
        ),
        {"oid": organization_id, "kind": source_kind, "skey": source_key},
    ).scalar()
    next_ver = int(max_ver or 0) + 1
    inserted = db.execute(
        text(
            """
            INSERT INTO source_document_versions
                (organization_id, source_kind, source_key, version, content_hash, filename, metadata)
            VALUES
                (CAST(:oid AS uuid), :kind, :skey, :ver, :hash, :filename, CAST(:meta AS jsonb))
            RETURNING id
            """
        ),
        {
            "oid": organization_id,
            "kind": source_kind,
            "skey": source_key,
            "ver": next_ver,
            "hash": content_hash,
            "filename": filename,
            "meta": json.dumps(metadata, default=str),
        },
    )
    vid = inserted.scalar()
    return str(vid), next_ver


def record_from_company_dna(
    db: Session,
    *,
    organization_id: UUID | str,
    artifact_kind: str,
    artifact_id: UUID | str,
    dna: Any = None,
) -> Optional[str]:
    if dna is None:
        try:
            from app.models.company_dna import CompanyDna

            dna = (
                db.query(CompanyDna)
                .filter(CompanyDna.organization_id == organization_id)
                .first()
            )
        except Exception:
            dna = None
    snap = dna_source_snapshot(dna)
    return record_generated_artifact(
        db,
        organization_id=organization_id,
        artifact_kind=artifact_kind,
        artifact_id=artifact_id,
        snapshot=snap,
    )
