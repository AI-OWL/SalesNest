"""
Audit Log API — Read-only audit trail for admin actions.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db_session
from app.features.auth.dependencies import get_current_user
from app.features.auth.rbac import require_admin_panel
from app.models.audit_logs import AuditLog
from app.models.profiles import Profile

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/logs")
async def get_audit_logs(
    page: int = 1,
    per_page: int = 50,
    user: dict = Depends(require_admin_panel),
):
    with get_db_session() as db:
        admin = db.query(Profile).filter(Profile.id == user["sub"]).first()
        if not admin or not admin.organization_id:
            raise HTTPException(status_code=403, detail="No organization")

        logs = (
            db.query(AuditLog)
            .filter(
                AuditLog.actor_id.in_(
                    db.query(Profile.id).filter(
                        Profile.organization_id == admin.organization_id
                    )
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
                "actor_id": str(log.actor_id),
                "action": log.action,
                "target_id": str(log.target_id) if log.target_id else None,
                "details": log.details,
                "ip_address": log.ip_address,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
