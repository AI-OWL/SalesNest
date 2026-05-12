"""
backend/app/features/hatch_admin/notification_routes.py

Mounts at: /api/hatch/admin/notifications
Registered in your main app router as:
    from app.features.hatch_admin.notification_routes import router as admin_notif_router
    app.include_router(admin_notif_router)
"""

from __future__ import annotations

import uuid
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db_session as get_db
from app.features.auth.dependencies import get_current_user  # your existing auth dep
from app.features.hatch_admin.notification_service import (
    delete_notification,
    get_admin_notifications,
    mark_all_read,
    mark_read,
)
from app.models.profiles import Profile

router = APIRouter(
    prefix="/api/hatch/admin/notifications",
    tags=["admin-notifications"],
    redirect_slashes=False,
)


# ── Schemas ──────────────────────────────────────────────────


class MarkReadRequest(BaseModel):
    notification_ids: List[str]


# ── Helper: resolve org id from the current admin user ───────


def _get_org_id(db: Session, current_user) -> UUID:
    """
    Pull ``organization_id`` from the authenticated user's profile row.

    The JWT issued by Supabase only carries ``sub`` (the user id), so we look
    up the profile in the DB to find their org. Raises 400 if the user has
    no profile or no linked organization.
    """
    profile = db.query(Profile).filter(Profile.id == current_user.id).first()
    if not profile or not profile.organization_id:
        raise HTTPException(status_code=400, detail="No organization linked to this account")
    return uuid.UUID(str(profile.organization_id))


# ── Routes ───────────────────────────────────────────────────


@router.get("/")
def list_notifications(
    filter: str = Query("all", pattern="^(all|unread|read)$"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    current_user=Depends(get_current_user),
):
    """
    Fetch paginated admin notifications for the current user's organization.
    This is the endpoint the Next.js proxy forwards /api/notifications to.
    """
    with get_db() as db:
        org_id = _get_org_id(db, current_user)
        return get_admin_notifications(db, org_id, filter=filter, page=page, limit=limit)


@router.patch("/read")
def batch_mark_read(
    payload: MarkReadRequest,
    current_user=Depends(get_current_user),
):
    with get_db() as db:
        org_id = _get_org_id(db, current_user)
        updated = mark_read(db, org_id, payload.notification_ids)
        db.commit()
    return {"ok": True, "updated": updated}


@router.post("/read-all")
def mark_all_as_read(current_user=Depends(get_current_user)):
    with get_db() as db:
        org_id = _get_org_id(db, current_user)
        updated = mark_all_read(db, org_id)
        db.commit()
    return {"ok": True, "updated": updated}


@router.post("/{notification_id}/read")
def mark_one_read(
    notification_id: str,
    current_user=Depends(get_current_user),
):
    with get_db() as db:
        org_id = _get_org_id(db, current_user)
        updated = mark_read(db, org_id, [notification_id])
        db.commit()
    return {"ok": True, "updated": updated}


@router.delete("/{notification_id}")
def remove_notification(
    notification_id: str,
    current_user=Depends(get_current_user),
):
    with get_db() as db:
        org_id = _get_org_id(db, current_user)
        deleted = delete_notification(db, org_id, notification_id)
        db.commit()
    if not deleted:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"ok": True}
