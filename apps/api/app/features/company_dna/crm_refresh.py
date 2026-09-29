"""Refresh Company Information from CRM and mark draft modules stale until regenerated."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple
from uuid import UUID

from sqlalchemy.orm import Session

from app.database import get_db_session
from app.models import CompanyDna, CRMConnection, HatchConfig, HatchCourse, HatchModule

logger = logging.getLogger(__name__)

DNA_CRM_REFRESH_KEY = "dna_crm_refresh"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _has_connected_crm(organization_id: UUID) -> bool:
    with get_db_session() as db:
        conn = (
            db.query(CRMConnection)
            .filter(
                CRMConnection.organization_id == organization_id,
                CRMConnection.status == "connected",
                CRMConnection.provider.in_(("hubspot", "salesforce", "followupboss")),
            )
            .first()
        )
        return bool(conn and conn.credentials_encrypted)


def mark_draft_modules_dna_stale(organization_id: UUID) -> int:
    """Flag draft Hatch modules so library UI prompts regeneration after DNA refresh."""
    ts = _utcnow().isoformat()
    marked = 0
    with get_db_session() as db:
        courses = (
            db.query(HatchCourse)
            .filter(
                HatchCourse.organization_id == organization_id,
                HatchCourse.status.in_(("draft", "published")),
            )
            .all()
        )
        for course in courses:
            modules = (
                db.query(HatchModule)
                .filter(
                    HatchModule.course_id == course.id,
                    HatchModule.status == "draft",
                )
                .all()
            )
            for module in modules:
                meta = (
                    dict(module.module_metadata or {})
                    if isinstance(module.module_metadata, dict)
                    else {}
                )
                if not meta.get("dna_context_at"):
                    meta["dna_context_at"] = (
                        course.updated_at.isoformat() if course.updated_at else ts
                    )
                meta["dna_stale"] = True
                meta["dna_stale_reason"] = "crm_refresh"
                meta["dna_stale_since"] = ts
                module.module_metadata = meta
                marked += 1
        db.flush()
    return marked


def _count_stale_draft_modules(db: Session, organization_id: UUID) -> int:
    courses = db.query(HatchCourse.id).filter(HatchCourse.organization_id == organization_id).all()
    if not courses:
        return 0
    course_ids = [c.id for c in courses]
    modules = (
        db.query(HatchModule.module_metadata)
        .filter(
            HatchModule.course_id.in_(course_ids),
            HatchModule.status == "draft",
        )
        .all()
    )
    count = 0
    for (meta,) in modules:
        if isinstance(meta, dict) and meta.get("dna_stale") is True:
            count += 1
    return count


def count_stale_draft_modules(organization_id: UUID, db: Optional[Session] = None) -> int:
    """Count draft modules flagged stale. Pass ``db`` to reuse an open session."""
    if db is not None:
        return _count_stale_draft_modules(db, organization_id)
    with get_db_session() as session:
        return _count_stale_draft_modules(session, organization_id)


def clear_module_dna_stale(module_id: UUID) -> None:
    """Call after module content is regenerated from current DNA."""
    with get_db_session() as db:
        module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not module:
            return
        meta = (
            dict(module.module_metadata or {}) if isinstance(module.module_metadata, dict) else {}
        )
        meta["dna_stale"] = False
        meta.pop("dna_stale_reason", None)
        meta.pop("dna_stale_since", None)
        meta["dna_context_at"] = _utcnow().isoformat()
        module.module_metadata = meta
        db.flush()


def merge_dna_crm_refresh_settings(organization_id: UUID, patch: Dict[str, Any]) -> None:
    from app.models import Organization

    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            return
        settings = dict(org.settings or {})
        current = dict(settings.get(DNA_CRM_REFRESH_KEY) or {})
        settings[DNA_CRM_REFRESH_KEY] = {**current, **patch}
        org.settings = settings
        db.flush()


def _read_dna_crm_refresh_settings(db: Session, organization_id: UUID) -> Dict[str, Any]:
    from app.models import Organization

    org = db.query(Organization).filter(Organization.id == organization_id).first()
    if not org or not isinstance(org.settings, dict):
        return {}
    raw = org.settings.get(DNA_CRM_REFRESH_KEY)
    return dict(raw) if isinstance(raw, dict) else {}


def get_dna_crm_refresh_settings(
    organization_id: UUID, db: Optional[Session] = None
) -> Dict[str, Any]:
    if db is not None:
        return _read_dna_crm_refresh_settings(db, organization_id)
    with get_db_session() as session:
        return _read_dna_crm_refresh_settings(session, organization_id)


def should_show_stale_draft_hint(
    organization_id: UUID, db: Optional[Session] = None
) -> Tuple[bool, int]:
    stale_count = count_stale_draft_modules(organization_id, db=db)
    if stale_count > 0:
        return True, stale_count
    refresh = get_dna_crm_refresh_settings(organization_id, db=db)
    if refresh.get("status") == "complete" and int(refresh.get("modules_marked_stale") or 0) > 0:
        return True, int(refresh.get("modules_marked_stale") or 0)
    return False, 0


def start_refresh_dna_from_crm(
    organization_id: UUID,
    timeline_days: int = 90,
) -> Dict[str, Any]:
    """
    Mark draft modules stale and return metadata for starting CRM enrichment.
    Caller should schedule run_admin_crm_enrichment_job in a background task.
    """
    if not _has_connected_crm(organization_id):
        raise ValueError("Connect HubSpot or Salesforce (or Follow Up Boss for contacts) first.")

    modules_marked = mark_draft_modules_dna_stale(organization_id)
    ts = _utcnow().isoformat()
    merge_dna_crm_refresh_settings(
        organization_id,
        {
            "status": "pending",
            "timeline_days": timeline_days,
            "started_at": ts,
            "updated_at": ts,
            "modules_marked_stale": modules_marked,
            "error": None,
        },
    )
    return {
        "status": "started",
        "timeline_days": timeline_days,
        "modules_marked_stale": modules_marked,
        "started_at": ts,
    }


async def run_refresh_dna_from_crm_job(organization_id: UUID, timeline_days: int) -> None:
    """Background: CRM enrichment + bump DNA build timestamp."""
    from app.features.company_dna.crm_intelligence import backfill_structured_dna_from_crm_snapshot
    from app.features.company_dna.service import recalculate_health_scores
    from app.features.hatch_ai.deep_enrichment import run_admin_crm_enrichment_job

    try:
        await run_admin_crm_enrichment_job(organization_id, timeline_days)

        with get_db_session() as db:
            dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            cfg = (
                db.query(HatchConfig).filter(HatchConfig.organization_id == organization_id).first()
            )
            if dna:
                dna.dna_built_at = _utcnow()
                if cfg:
                    backfill_structured_dna_from_crm_snapshot(dna, cfg)
                dna.health_scores = recalculate_health_scores(dna)
                dna.updated_at = _utcnow()
                db.flush()

        merge_dna_crm_refresh_settings(
            organization_id,
            {
                "status": "complete",
                "updated_at": _utcnow().isoformat(),
                "error": None,
            },
        )
    except Exception as e:
        logger.exception("refresh_dna_from_crm failed org=%s", organization_id)
        merge_dna_crm_refresh_settings(
            organization_id,
            {
                "status": "failed",
                "updated_at": _utcnow().isoformat(),
                "error": str(e)[:2000],
            },
        )
