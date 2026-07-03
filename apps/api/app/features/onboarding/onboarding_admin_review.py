"""Flag onboarding submissions for platform admin review (shared org.settings JSON)."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from app.database import get_db_session
from app.models.organizations import Organization

logger = logging.getLogger(__name__)


def _parse_review(settings: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    raw = (settings or {}).get("onboarding_admin_review")
    return dict(raw) if isinstance(raw, dict) else {}


def mark_pending_admin_review(
    *,
    organization_id: str,
    organization_name: str,
    admin_email: str,
    admin_name: str,
    rag_session_id: Optional[str] = None,
) -> None:
    org_id_raw = str(organization_id or "").strip()
    if not org_id_raw:
        return

    try:
        org_uuid = UUID(org_id_raw)
    except ValueError:
        logger.warning("onboarding.admin_review_invalid_org_id org=%s", org_id_raw)
        return

    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_uuid).first()
        if not org:
            logger.warning("onboarding.admin_review_org_missing org=%s", org_id_raw)
            return

        settings = dict(org.settings or {})
        review = _parse_review(settings)
        if review.get("status") == "approved":
            return

        settings["onboarding_admin_review"] = {
            "status": "pending",
            "submitted_at": datetime.now(timezone.utc).isoformat(),
            "organization_name": (organization_name or org.name or "").strip(),
            "admin_email": (admin_email or "").strip(),
            "admin_name": (admin_name or "").strip(),
            "rag_session_id": (rag_session_id or review.get("rag_session_id") or "").strip()
            or None,
        }
        org.settings = settings
        db.flush()

    logger.info(
        "onboarding.admin_review_pending org=%s rag_session=%s",
        org_id_raw,
        rag_session_id,
    )


def mark_onboarding_admin_review_approved(*, organization_id: str) -> None:
    """Mark platform onboarding review approved after DNA reaches the completeness threshold."""
    org_id_raw = str(organization_id or "").strip()
    if not org_id_raw:
        return

    try:
        org_uuid = UUID(org_id_raw)
    except ValueError:
        logger.warning("onboarding.admin_review_invalid_org_id org=%s", org_id_raw)
        return

    with get_db_session() as db:
        org = db.query(Organization).filter(Organization.id == org_uuid).first()
        if not org:
            logger.warning("onboarding.admin_review_org_missing org=%s", org_id_raw)
            return

        settings = dict(org.settings or {})
        review = _parse_review(settings)
        settings["onboarding_admin_review"] = {
            **review,
            "status": "approved",
            "approved_at": datetime.now(timezone.utc).isoformat(),
            "organization_name": (review.get("organization_name") or org.name or "").strip(),
        }
        org.settings = settings
        db.flush()

    logger.info("onboarding.admin_review_approved org=%s", org_id_raw)
