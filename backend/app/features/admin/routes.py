"""
Admin API Routes

All endpoints here are server-enforced and protected via RBAC.
"""

import logging
import secrets
from datetime import datetime
from typing import Dict, List, Optional
from uuid import UUID, uuid4

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, or_

from app.config import settings
from app.database import get_db_session
from app.features.auth.rbac import (
    UserRole,
    normalize_role,
    require_admin_panel,
    require_superadmin,
)
from app.features.auth.routes import get_current_user
from app.models import AuditLog, Profile, RBACRolePermission

from .dto import (
    AdminUserListItem,
    AdminUserListResponse,
    CreateUserRequest,
    RBACMatrixResponse,
    RBACMatrixUpdateRequest,
    RolePermissions,
    UpdateUserRoleRequest,
)

logger = logging.getLogger(__name__)
router = APIRouter()


ROLE_OPTIONS: List[str] = [
    UserRole.SUPERADMIN.value,
    UserRole.ADMIN.value,
    UserRole.MANAGER.value,
    UserRole.SALESREP.value,
]

PERMISSION_CATALOG: List[Dict[str, str]] = [
    {
        "key": "revenue.view",
        "label": "View Revenue",
        "description": "View revenue, analytics and performance dashboards.",
    },
    {
        "key": "leads.delete",
        "label": "Delete Leads",
        "description": "Delete leads (destructive action).",
    },
    {
        "key": "data.export",
        "label": "Export Data",
        "description": "Export CSV / reports / analytics data.",
    },
    {
        "key": "users.manage",
        "label": "Manage Users",
        "description": "View users and change user roles.",
    },
    {
        "key": "rbac.manage",
        "label": "Manage RBAC",
        "description": "Update role permission assignments.",
    },
    {
        "key": "auditlogs.view",
        "label": "View Audit Logs",
        "description": "View administrative audit logs.",
    },
]


def _permission_keys() -> List[str]:
    return [p["key"] for p in PERMISSION_CATALOG]


def _default_role_permissions() -> Dict[str, List[str]]:
    """
    Default RBAC matrix (persisted on first use if empty).
    """
    keys = _permission_keys()
    return {
        UserRole.SUPERADMIN.value: keys,
        UserRole.ADMIN.value: [
            "revenue.view",
            "data.export",
            "users.manage",
            "auditlogs.view",
        ],
        UserRole.MANAGER.value: [
            "revenue.view",
            "data.export",
        ],
        UserRole.SALESREP.value: [],
    }


def _write_audit_log(
    *,
    actor_profile_id: UUID,
    action: str,
    request: Optional[Request] = None,
    target_profile_id: Optional[UUID] = None,
    metadata: Optional[dict] = None,
) -> None:
    ip = None
    ua = None
    if request is not None:
        ip = request.client.host if request.client else None
        ua = request.headers.get("user-agent")

    with get_db_session() as db:
        db.add(
            AuditLog(
                actor_profile_id=actor_profile_id,
                action=action,
                target_profile_id=target_profile_id,
                meta=metadata or {},
                ip_address=ip,
                user_agent=ua,
            )
        )


def _ensure_matrix_seeded() -> None:
    """
    Seed default RBAC matrix if the table is empty.
    """
    with get_db_session() as db:
        existing = db.query(RBACRolePermission).limit(1).all()
        if existing:
            return

        defaults = _default_role_permissions()
        for role, perms in defaults.items():
            for key in perms:
                db.add(RBACRolePermission(role=role, permission_key=key))


def _build_rbac_matrix_response() -> RBACMatrixResponse:
    with get_db_session() as db:
        rows = db.query(RBACRolePermission).all()

    by_role: Dict[str, List[str]] = {r: [] for r in ROLE_OPTIONS}
    for row in rows:
        role = normalize_role(row.role).value
        if role not in by_role:
            by_role[role] = []
        if row.permission_key in _permission_keys():
            by_role[role].append(row.permission_key)

    assignments = [
        RolePermissions(role=role, permission_keys=sorted(list(set(perms))))
        for role, perms in by_role.items()
    ]

    return RBACMatrixResponse(
        roles=ROLE_OPTIONS,
        permissions=PERMISSION_CATALOG,
        assignments=assignments,
    )


async def _supabase_admin_create_or_invite_user(
    *,
    email: str,
    full_name: Optional[str],
    invite: bool,
    password: Optional[str],
) -> UUID:
    """
    Create or invite a user using Supabase Auth Admin API (service-role key).
    Returns the new auth user UUID.
    """
    if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_ROLE_KEY:
        raise HTTPException(
            status_code=500,
            detail="Supabase admin is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).",
        )

    headers = {
        "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
    }

    # Prefer invite flow (no password) for production UX, if SMTP is configured.
    if invite:
        url = f"{settings.SUPABASE_URL}/auth/v1/invite"
        payload = {
            "email": email,
            "data": {"full_name": full_name} if full_name else {},
        }
    else:
        if not password:
            raise HTTPException(status_code=400, detail="Password is required when invite=false")
        url = f"{settings.SUPABASE_URL}/auth/v1/admin/users"
        payload = {
            "email": email,
            "password": password,
            "email_confirm": True,
            "user_metadata": {"full_name": full_name} if full_name else {},
        }

    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code >= 400:
            # Supabase returns useful details in JSON
            try:
                data = resp.json()
                detail = data.get("msg") or data.get("message") or data
            except Exception:
                detail = resp.text
            raise HTTPException(status_code=resp.status_code, detail=detail)

        data = resp.json()
        # Both invite and create return a user object (or wrapper)
        user_obj = data.get("user") if isinstance(data, dict) else None
        if user_obj and isinstance(user_obj, dict):
            user_id = user_obj.get("id")
        else:
            user_id = data.get("id") if isinstance(data, dict) else None

        if not user_id:
            raise HTTPException(status_code=500, detail="Supabase admin returned no user id")

        return UUID(str(user_id))


@router.post("/users", response_model=AdminUserListItem)
async def create_user(
    payload: CreateUserRequest,
    request: Request,
    admin_role: UserRole = Depends(require_admin_panel),
    current_user=Depends(get_current_user),
):
    """
    Create (or invite) a user and set their role (Admin/SuperAdmin only).

    Rules:
    - Only SuperAdmin can create Admin/SuperAdmin users.
    - Admin can create Manager/SalesRep users.
    """
    desired_role = normalize_role(payload.role).value
    if desired_role not in ROLE_OPTIONS:
        raise HTTPException(status_code=400, detail="Invalid role")

    if (
        desired_role in {UserRole.ADMIN.value, UserRole.SUPERADMIN.value}
        and admin_role != UserRole.SUPERADMIN
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only superadmin can create admin/superadmin users",
        )

    email = payload.email.strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="Email is required")

    # Local DB mode: create profile only (no auth user)
    if settings.DB_MODE == "local":
        new_id = uuid4()
        with get_db_session() as db:
            db.add(
                Profile(
                    id=new_id,
                    email=email,
                    full_name=payload.full_name,
                    role=desired_role,
                    onboarding_completed=False,
                )
            )
        _write_audit_log(
            actor_profile_id=UUID(str(current_user.id)),
            action="admin.user.create",
            request=request,
            target_profile_id=new_id,
            metadata={"role": desired_role, "invite": payload.invite, "mode": "local"},
        )
        return AdminUserListItem(
            id=str(new_id),
            email=email,
            full_name=payload.full_name,
            role=desired_role,
            status="pending",
            onboarding_completed=False,
        )

    # Supabase mode: create/invite auth user, then ensure profile row exists with role
    password = payload.password
    if payload.invite is False and not password:
        # Generate a safe temporary password if admin chooses create-user without password
        password = secrets.token_urlsafe(18)

    auth_user_id = await _supabase_admin_create_or_invite_user(
        email=email,
        full_name=payload.full_name,
        invite=payload.invite,
        password=password,
    )

    with get_db_session() as db:
        profile = db.query(Profile).filter(Profile.id == auth_user_id).first()
        if not profile:
            profile = Profile(
                id=auth_user_id,
                email=email,
                full_name=payload.full_name,
                role=desired_role,
                onboarding_completed=False,
            )
        else:
            profile.email = email
            if payload.full_name:
                profile.full_name = payload.full_name
            profile.role = desired_role
            profile.updated_at = datetime.utcnow()

        db.add(profile)
        db.flush()

    _write_audit_log(
        actor_profile_id=UUID(str(current_user.id)),
        action="admin.user.create",
        request=request,
        target_profile_id=auth_user_id,
        metadata={"role": desired_role, "invite": payload.invite},
    )

    return AdminUserListItem(
        id=str(auth_user_id),
        email=email,
        full_name=payload.full_name,
        role=desired_role,
        status="pending",
        onboarding_completed=False,
    )


@router.get("/users", response_model=AdminUserListResponse)
async def list_users(
    limit: int = Query(25, ge=1, le=200),
    offset: int = Query(0, ge=0),
    search: Optional[str] = Query(None, description="Search by email or full name"),
    user_role: UserRole = Depends(require_admin_panel),
    current_user=Depends(get_current_user),
):
    """
    List users for admin panel (Admin/SuperAdmin only).
    """
    with get_db_session() as db:
        q = db.query(Profile)

        if search:
            like = f"%{search.strip()}%"
            q = q.filter(or_(Profile.email.ilike(like), Profile.full_name.ilike(like)))

        total = q.count()

        profiles = q.order_by(Profile.created_at.desc()).offset(offset).limit(limit).all()

        users = []
        for p in profiles:
            role = normalize_role(p.role).value
            status_value = "active" if bool(p.onboarding_completed) else "pending"
            users.append(
                AdminUserListItem(
                    id=str(p.id),
                    email=p.email,
                    full_name=p.full_name,
                    role=role,
                    status=status_value,
                    onboarding_completed=bool(p.onboarding_completed),
                )
            )

        return AdminUserListResponse(users=users, total=total, limit=limit, offset=offset)


@router.patch("/users/{user_id}/role", response_model=AdminUserListItem)
async def update_user_role(
    user_id: str,
    payload: UpdateUserRoleRequest,
    request: Request,
    admin_role: UserRole = Depends(require_admin_panel),
    current_user=Depends(get_current_user),
):
    """
    Update a user's role (Admin/SuperAdmin only).

    - Only SuperAdmin can grant/revoke SuperAdmin.
    - Prevent removing the last SuperAdmin.
    """
    desired = normalize_role(payload.role).value
    if desired not in ROLE_OPTIONS:
        raise HTTPException(status_code=400, detail="Invalid role")

    actor_id = UUID(str(current_user.id))
    actor_role = admin_role

    # Only superadmin can set superadmin
    if desired == UserRole.SUPERADMIN.value and actor_role != UserRole.SUPERADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only superadmin can grant superadmin role",
        )

    target_uuid = UUID(str(user_id))

    with get_db_session() as db:
        target = db.query(Profile).filter(Profile.id == target_uuid).first()
        if not target:
            raise HTTPException(status_code=404, detail="User not found")

        current_target_role = normalize_role(target.role)

        # Admin cannot modify a superadmin
        if current_target_role == UserRole.SUPERADMIN and actor_role != UserRole.SUPERADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only superadmin can modify a superadmin user",
            )

        # Prevent removing the last superadmin
        if current_target_role == UserRole.SUPERADMIN and desired != UserRole.SUPERADMIN.value:
            remaining = (
                db.query(func.count(Profile.id))
                .filter(Profile.role.ilike(UserRole.SUPERADMIN.value))
                .scalar()
                or 0
            )
            if remaining <= 1:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Cannot remove the last superadmin",
                )

        target.role = desired
        target.updated_at = datetime.utcnow()
        db.add(target)
        db.flush()

        _write_audit_log(
            actor_profile_id=actor_id,
            action="admin.user.role.update",
            request=request,
            target_profile_id=target_uuid,
            metadata={
                "previous_role": current_target_role.value,
                "new_role": desired,
            },
        )

        status_value = "active" if bool(target.onboarding_completed) else "pending"
        return AdminUserListItem(
            id=str(target.id),
            email=target.email,
            full_name=target.full_name,
            role=normalize_role(target.role).value,
            status=status_value,
            onboarding_completed=bool(target.onboarding_completed),
        )


@router.get("/rbac/matrix", response_model=RBACMatrixResponse)
async def get_rbac_matrix(
    user_role: UserRole = Depends(require_admin_panel),
    current_user=Depends(get_current_user),
):
    """
    Return role-permissions matrix for admin UI.

    - Admins can view.
    - SuperAdmins can edit (via PUT).
    """
    _ensure_matrix_seeded()
    return _build_rbac_matrix_response()


@router.put("/rbac/matrix", response_model=RBACMatrixResponse)
async def update_rbac_matrix(
    payload: RBACMatrixUpdateRequest,
    request: Request,
    user_role: UserRole = Depends(require_superadmin),
    current_user=Depends(get_current_user),
):
    """
    Replace the role-permissions matrix (SuperAdmin only).
    """
    allowed_keys = set(_permission_keys())
    allowed_roles = set(ROLE_OPTIONS)

    normalized: Dict[str, List[str]] = {}
    for item in payload.assignments:
        role = normalize_role(item.role).value
        if role not in allowed_roles:
            raise HTTPException(status_code=400, detail=f"Invalid role: {item.role}")

        keys = []
        for k in item.permission_keys:
            if k not in allowed_keys:
                raise HTTPException(status_code=400, detail=f"Invalid permission: {k}")
            keys.append(k)

        normalized[role] = sorted(list(set(keys)))

    # Ensure all roles exist in payload (fill missing with empty)
    for role in ROLE_OPTIONS:
        normalized.setdefault(role, [])

    with get_db_session() as db:
        db.query(RBACRolePermission).delete()
        for role, keys in normalized.items():
            for key in keys:
                db.add(RBACRolePermission(role=role, permission_key=key))

    _write_audit_log(
        actor_profile_id=UUID(str(current_user.id)),
        action="admin.rbac.matrix.update",
        request=request,
        metadata={"assignments": normalized},
    )

    return _build_rbac_matrix_response()
