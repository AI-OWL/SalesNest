"""
Audit Log API — Read-only audit trail for admin actions.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db_session
from app.features.auth import AuthContext, require_admin
from app.models.audit_logs import AuditLog
from app.models.profiles import Profile

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/logs")
async def get_audit_logs(
    page: int = 1,
    per_page: int = 50,
    auth: AuthContext = Depends(require_admin()),
):
    with get_db_session() as db:
        logs = (
            db.query(AuditLog)
            .filter(
                AuditLog.actor_profile_id.in_(
                    db.query(Profile.id).filter(Profile.organization_id == auth.org_id)
                )
            )
            .order_by(AuditLog.created_at.desc())
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )

        return [
            {
                "id": str(log.id),
                "actor_id": str(log.actor_profile_id),
                "action": log.action,
                "target_id": str(log.target_profile_id) if log.target_profile_id else None,
                "details": log.metadata_,
                "ip_address": log.ip_address,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
