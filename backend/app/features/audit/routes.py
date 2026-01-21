"""
Audit Logs API Routes

Admin-only endpoints for viewing system audit logs.
"""

import logging
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import aliased

from app.database import get_db_session
from app.features.auth.rbac import UserRole, require_admin_panel
from app.features.auth.routes import get_current_user
from app.models import AuditLog, Profile

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/logs")
async def get_audit_logs(
    limit: int = Query(50, ge=1, le=1000, description="Number of logs to return"),
    offset: int = Query(0, ge=0, description="Offset for pagination"),
    user_id: Optional[str] = Query(None, description="Filter by user ID"),
    action: Optional[str] = Query(None, description="Filter by action type"),
    start_date: Optional[datetime] = Query(None, description="Start date filter"),
    end_date: Optional[datetime] = Query(None, description="End date filter"),
    user_role: UserRole = Depends(require_admin_panel),
    current_user=Depends(get_current_user),
):
    """
    Get audit logs (Admin only).

    Returns paginated list of audit log entries.
    """
    actor_profile = aliased(Profile)
    target_profile = aliased(Profile)

    with get_db_session() as db:
        q = (
            db.query(
                AuditLog,
                actor_profile.email.label("actor_email"),
                target_profile.email.label("target_email"),
            )
            .join(actor_profile, actor_profile.id == AuditLog.actor_profile_id)
            .outerjoin(target_profile, target_profile.id == AuditLog.target_profile_id)
        )

        if user_id:
            try:
                uid = UUID(str(user_id))
                q = q.filter(AuditLog.actor_profile_id == uid)
            except Exception:
                # Allow filtering by actor email substring if not a UUID
                q = q.filter(actor_profile.email.ilike(f"%{user_id}%"))

        if action:
            q = q.filter(AuditLog.action.ilike(f"%{action}%"))

        if start_date:
            q = q.filter(AuditLog.created_at >= start_date)

        if end_date:
            q = q.filter(AuditLog.created_at <= end_date)

        total = q.count()
        rows = q.order_by(AuditLog.created_at.desc()).offset(offset).limit(limit).all()

        logs = []
        for log, actor_email, target_email in rows:
            logs.append(
                {
                    "id": str(log.id),
                    "actor_profile_id": str(log.actor_profile_id),
                    "actor_email": actor_email,
                    "action": log.action,
                    "target_profile_id": (
                        str(log.target_profile_id) if log.target_profile_id else None
                    ),
                    "target_email": target_email,
                    "metadata": log.meta or {},
                    "ip_address": log.ip_address,
                    "user_agent": log.user_agent,
                    "created_at": log.created_at.isoformat() if log.created_at else None,
                }
            )

        return {"logs": logs, "total": total, "limit": limit, "offset": offset}


@router.get("/logs/{log_id}")
async def get_audit_log(
    log_id: str,
    user_role: UserRole = Depends(require_admin_panel),
    current_user=Depends(get_current_user),
):
    """
    Get a specific audit log entry by ID (Admin only).
    """
    try:
        log_uuid = UUID(str(log_id))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid log id")

    with get_db_session() as db:
        log = db.query(AuditLog).filter(AuditLog.id == log_uuid).first()
        if not log:
            raise HTTPException(status_code=404, detail="Audit log not found")

        return {
            "id": str(log.id),
            "actor_profile_id": str(log.actor_profile_id),
            "action": log.action,
            "target_profile_id": str(log.target_profile_id) if log.target_profile_id else None,
            "metadata": log.meta or {},
            "ip_address": log.ip_address,
            "user_agent": log.user_agent,
            "created_at": log.created_at.isoformat() if log.created_at else None,
        }


@router.get("/stats")
async def get_audit_stats(
    user_role: UserRole = Depends(require_admin_panel),
    current_user=Depends(get_current_user),
):
    """
    Get audit log statistics (Admin only).

    Returns summary statistics about audit logs.
    """
    now = datetime.utcnow()
    start_today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    with get_db_session() as db:
        total_logs = db.query(func.count(AuditLog.id)).scalar() or 0
        logs_today = (
            db.query(func.count(AuditLog.id)).filter(AuditLog.created_at >= start_today).scalar()
            or 0
        )

        most_common_actions = (
            db.query(AuditLog.action, func.count(AuditLog.id).label("count"))
            .group_by(AuditLog.action)
            .order_by(func.count(AuditLog.id).desc())
            .limit(10)
            .all()
        )

        most_active_users = (
            db.query(AuditLog.actor_profile_id, func.count(AuditLog.id).label("count"))
            .group_by(AuditLog.actor_profile_id)
            .order_by(func.count(AuditLog.id).desc())
            .limit(10)
            .all()
        )

    return {
        "total_logs": total_logs,
        "logs_today": logs_today,
        "most_active_users": [
            {"actor_profile_id": str(uid), "count": count} for uid, count in most_active_users
        ],
        "most_common_actions": [{"action": a, "count": c} for a, c in most_common_actions],
    }
