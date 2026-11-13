"""Read access for training sessions: owner, or org admin/owner coaching a teammate."""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.database import get_db_session
from app.features.auth.context import AuthContext
from app.models.profiles import Profile


def _profile_org_id(db: Session, user_id: UUID) -> Optional[UUID]:
    row = db.query(Profile.organization_id).filter(Profile.id == user_id).first()
    if not row:
        return None
    return row[0]


def viewer_can_read_user_sessions(auth: AuthContext, target_user_id: UUID) -> bool:
    """True when listing another member's practice history is allowed."""
    if auth.user_id == target_user_id:
        return True
    if not auth.is_admin:
        return False
    viewer_orgs = {o for o in (auth.org_id, auth.home_org_id) if o}
    if not viewer_orgs:
        return False

    def _check() -> bool:
        with get_db_session() as db:
            target_org = _profile_org_id(db, target_user_id)
            return bool(target_org and target_org in viewer_orgs)

    return _check()


async def viewer_can_read_user_sessions_async(auth: AuthContext, target_user_id: UUID) -> bool:
    return await run_in_threadpool(viewer_can_read_user_sessions, auth, target_user_id)


def viewer_can_read_session(auth: AuthContext, session_owner_id: UUID) -> bool:
    return viewer_can_read_user_sessions(auth, session_owner_id)


async def viewer_can_read_session_async(auth: AuthContext, session_owner_id: UUID) -> bool:
    return await viewer_can_read_user_sessions_async(auth, session_owner_id)


async def require_session_read_access(auth: AuthContext, session_owner_id: UUID) -> None:
    if await viewer_can_read_session_async(auth, session_owner_id):
        return
    raise HTTPException(status_code=403, detail="Not authorized")
