"""
Admin API — User management, role changes, RBAC permission matrix.
"""

import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request

from app.database import get_db_session
from app.features.auth.dependencies import get_current_user
from app.features.auth.rbac import UserRole, require_admin_panel
from app.models.audit_logs import AuditLog
from app.models.profiles import Profile
from app.models.rbac_role_permissions import RbacRolePermission

from .dto import ChangeRoleRequest, RbacPermissionRow, UserSummary

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/users", response_model=list[UserSummary])
async def list_users(
    page: int = 1,
    per_page: int = 50,
    user: dict = Depends(require_admin_panel),
):
    with get_db_session() as db:
        admin = db.query(Profile).filter(Profile.id == user["sub"]).first()
        if not admin or not admin.organization_id:
            raise HTTPException(status_code=403, detail="No organization")

        query = (
            db.query(Profile)
            .filter(Profile.organization_id == admin.organization_id)
            .order_by(Profile.created_at.desc())
        )
        users = query.offset((page - 1) * per_page).limit(per_page).all()
        return [UserSummary.model_validate(u) for u in users]


@router.post("/change-role")
async def change_role(
    payload: ChangeRoleRequest,
    request: Request,
    user: dict = Depends(require_admin_panel),
):
    with get_db_session() as db:
        actor = db.query(Profile).filter(Profile.id == user["sub"]).first()
        target = db.query(Profile).filter(Profile.id == payload.user_id).first()

        if not actor or not target:
            raise HTTPException(status_code=404, detail="User not found")

        if str(actor.organization_id) != str(target.organization_id):
            raise HTTPException(status_code=403, detail="Cross-org operation denied")

        old_role = target.role
        target.role = payload.new_role

        log = AuditLog(
            actor_profile_id=actor.id,
            action="role_change",
            target_profile_id=target.id,
            metadata_={"old_role": old_role, "new_role": payload.new_role},
            ip_address=request.client.host if request.client else None,
        )
        db.add(log)
        db.flush()

        return {"success": True, "old_role": old_role, "new_role": payload.new_role}


@router.get("/rbac-matrix", response_model=list[RbacPermissionRow])
async def get_rbac_matrix(user: dict = Depends(require_admin_panel)):
    with get_db_session() as db:
        rows = db.query(RbacRolePermission).all()
        return [RbacPermissionRow.model_validate(r) for r in rows]
