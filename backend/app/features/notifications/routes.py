"""
Notifications Routes — In-app notification inbox and preferences.
"""

import logging
import uuid
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.database import get_db_session
from app.features.auth import AuthContext, get_auth_context
from app.models import Base

logger = logging.getLogger(__name__)
router = APIRouter()


# ── Inline model (avoids separate migration file for now) ────────────────────

class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = {"extend_existing": True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False)
    type = Column(String(50), nullable=False)
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=True)
    action_url = Column(String(500), nullable=True)
    action_label = Column(String(100), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False)
    read_at = Column(DateTime(timezone=True), nullable=True)
    metadata_ = Column("metadata", JSONB, nullable=True)


class NotificationPreferences(Base):
    __tablename__ = "notification_preferences"
    __table_args__ = {"extend_existing": True}

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, unique=True)
    preferences = Column(JSONB, nullable=False, default=dict)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)


# ── Default preferences ──────────────────────────────────────────────────────

DEFAULT_PREFERENCES = {
    "mute_all": False,
    "frequency": "realtime",
    "call_completed": {"push": True, "email": True},
    "call_score_ready": {"push": True, "email": False},
    "perfect_call": {"push": True, "email": True},
    "badge_earned": {"push": True, "email": True},
    "streak_reminder": {"push": True, "email": False},
    "streak_at_risk": {"push": True, "email": False},
    "streak_milestone": {"push": True, "email": True},
    "leaderboard_rank_change": {"push": True, "email": False},
    "weekly_leaderboard": {"push": False, "email": True},
    "team_member_joined": {"push": True, "email": True},
    "invite_accepted": {"push": True, "email": True},
    "teammate_milestone": {"push": True, "email": False},
    "research_complete": {"push": True, "email": False},
    "bulk_research_done": {"push": True, "email": True},
    "persona_created": {"push": True, "email": False},
    "product_updates": {"push": False, "email": True},
    "security_alerts": {"push": True, "email": True},
    "billing_notifications": {"push": False, "email": True},
}


# ── Pydantic schemas ──────────────────────────────────────────────────────────

class NotificationOut(BaseModel):
    id: str
    type: str
    title: str
    body: Optional[str] = None
    action_url: Optional[str] = None
    action_label: Optional[str] = None
    is_read: bool
    created_at: str
    read_at: Optional[str] = None

    class Config:
        from_attributes = True


class NotificationListResponse(BaseModel):
    notifications: List[NotificationOut]
    total: int
    unread_count: int
    has_more: bool


class MarkReadRequest(BaseModel):
    notification_id: str


class PreferencesUpdate(BaseModel):
    preferences: dict


# ── Helper: serialize notification ───────────────────────────────────────────

def _serialize(n: Notification) -> dict:
    return {
        "id": str(n.id),
        "type": n.type,
        "title": n.title,
        "body": n.body,
        "action_url": n.action_url,
        "action_label": n.action_label,
        "is_read": n.is_read,
        "created_at": n.created_at.isoformat() if n.created_at else None,
        "read_at": n.read_at.isoformat() if n.read_at else None,
    }


# ── Routes ───────────────────────────────────────────────────────────────────

@router.get("", response_model=NotificationListResponse)
async def list_notifications(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    filter: str = Query("all"),
    auth: AuthContext = Depends(get_auth_context),
):
    """List notifications for the current user with pagination and filtering."""
    with get_db_session() as db:
        try:
            query = db.query(Notification).filter(
                Notification.user_id == auth.user_id
            )

            if filter == "unread":
                query = query.filter(Notification.is_read == False)  # noqa: E712
            elif filter in ("achievement", "achievements"):
                query = query.filter(Notification.type.in_(["achievement", "badge", "points"]))
            elif filter == "streak":
                query = query.filter(Notification.type.in_(["streak", "streak_risk", "streak_milestone"]))
            elif filter == "team":
                query = query.filter(Notification.type.in_(["team", "invite_accepted"]))
            elif filter == "system":
                query = query.filter(Notification.type.in_(["system", "security", "update"]))

            total = query.count()
            unread_count = db.query(Notification).filter(
                Notification.user_id == auth.user_id,
                Notification.is_read == False,  # noqa: E712
            ).count()

            notifications = (
                query
                .order_by(Notification.created_at.desc())
                .offset((page - 1) * limit)
                .limit(limit)
                .all()
            )

            has_more = (page * limit) < total

            return {
                "notifications": [_serialize(n) for n in notifications],
                "total": total,
                "unread_count": unread_count,
                "has_more": has_more,
            }
        except Exception:
            # Table may not exist yet — return empty
            return {
                "notifications": [],
                "total": 0,
                "unread_count": 0,
                "has_more": False,
            }


@router.get("/unread-count")
async def get_unread_count(auth: AuthContext = Depends(get_auth_context)):
    """Get unread notification count for sidebar badge."""
    with get_db_session() as db:
        try:
            count = db.query(Notification).filter(
                Notification.user_id == auth.user_id,
                Notification.is_read == False,  # noqa: E712
            ).count()
            return {"count": count}
        except Exception:
            return {"count": 0}


@router.post("/{notification_id}/read")
async def mark_as_read(
    notification_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    """Mark a single notification as read."""
    with get_db_session() as db:
        try:
            n = db.query(Notification).filter(
                Notification.id == notification_id,
                Notification.user_id == auth.user_id,
            ).first()
            if not n:
                raise HTTPException(status_code=404, detail="Notification not found")
            if not n.is_read:
                n.is_read = True
                n.read_at = datetime.utcnow()
                db.flush()
            return {"success": True}
        except HTTPException:
            raise
        except Exception:
            return {"success": False}


@router.post("/read-all")
async def mark_all_read(auth: AuthContext = Depends(get_auth_context)):
    """Mark all notifications as read for the current user."""
    with get_db_session() as db:
        try:
            now = datetime.utcnow()
            db.query(Notification).filter(
                Notification.user_id == auth.user_id,
                Notification.is_read == False,  # noqa: E712
            ).update({"is_read": True, "read_at": now})
            db.flush()
            return {"success": True}
        except Exception:
            return {"success": True}


@router.delete("/{notification_id}")
async def delete_notification(
    notification_id: str,
    auth: AuthContext = Depends(get_auth_context),
):
    """Delete a single notification."""
    with get_db_session() as db:
        try:
            n = db.query(Notification).filter(
                Notification.id == notification_id,
                Notification.user_id == auth.user_id,
            ).first()
            if n:
                db.delete(n)
                db.flush()
            return {"success": True}
        except Exception:
            return {"success": True}


@router.get("/preferences")
async def get_preferences(auth: AuthContext = Depends(get_auth_context)):
    """Get notification preferences for the current user."""
    with get_db_session() as db:
        try:
            prefs = db.query(NotificationPreferences).filter(
                NotificationPreferences.user_id == auth.user_id
            ).first()
            if prefs:
                merged = {**DEFAULT_PREFERENCES, **prefs.preferences}
                return {"preferences": merged}
            return {"preferences": DEFAULT_PREFERENCES}
        except Exception:
            return {"preferences": DEFAULT_PREFERENCES}


@router.patch("/preferences")
async def update_preferences(
    payload: PreferencesUpdate,
    auth: AuthContext = Depends(get_auth_context),
):
    """Update notification preferences for the current user."""
    with get_db_session() as db:
        try:
            prefs = db.query(NotificationPreferences).filter(
                NotificationPreferences.user_id == auth.user_id
            ).first()
            if prefs:
                prefs.preferences = {**prefs.preferences, **payload.preferences}
            else:
                prefs = NotificationPreferences(
                    user_id=auth.user_id,
                    preferences={**DEFAULT_PREFERENCES, **payload.preferences},
                )
                db.add(prefs)
            db.flush()
            return {"success": True, "preferences": prefs.preferences}
        except Exception as e:
            logger.error(f"Failed to update notification preferences: {e}")
            raise HTTPException(status_code=500, detail="Failed to save preferences")


# ── Internal helper: create a notification ────────────────────────────────────

def create_notification(
    db,
    user_id,
    type: str,
    title: str,
    body: str = None,
    action_url: str = None,
    action_label: str = None,
    metadata: dict = None,
) -> None:
    """Create a notification for a user. Call from other services."""
    try:
        n = Notification(
            user_id=user_id,
            type=type,
            title=title,
            body=body,
            action_url=action_url,
            action_label=action_label,
            metadata_=metadata,
        )
        db.add(n)
    except Exception as e:
        logger.error(f"Failed to create notification: {e}")
