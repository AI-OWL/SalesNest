"""Session API security — rep-private during PENDING_REP_REVIEW."""

from __future__ import annotations

from uuid import UUID

from fastapi import Depends, HTTPException

from app.call_capture.sessions.repository import UnifiedSessionRepository
from app.call_capture.sessions.state_machine import admin_blocked_during_rep_review, rep_can_view
from app.features.auth.context import AuthContext, get_auth_context, require_org

_repo = UnifiedSessionRepository()


async def require_session_access(
    session_id: UUID,
    auth: AuthContext = Depends(require_org()),
) -> tuple[AuthContext, object]:
    row = _repo.get(session_id)
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    if not auth.org_id or row.organization_id != auth.org_id:
        raise HTTPException(status_code=403, detail="Not allowed")

    is_owner = row.sales_rep_id == auth.user_id
    if admin_blocked_during_rep_review(row.state, is_owner=is_owner, is_admin=auth.is_admin):
        raise HTTPException(
            status_code=403,
            detail="Session is pending rep review — admin access blocked until release",
        )
    if not rep_can_view(row.state, is_owner=is_owner, is_admin=auth.is_admin):
        raise HTTPException(status_code=403, detail="Not allowed")

    return auth, row


async def require_session_owner(
    session_id: UUID,
    auth: AuthContext = Depends(require_org()),
) -> tuple[AuthContext, object]:
    row = _repo.get(session_id)
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    if row.sales_rep_id != auth.user_id:
        raise HTTPException(status_code=403, detail="Rep-only endpoint")
    return auth, row


async def require_session_admin(
    session_id: UUID,
    auth: AuthContext = Depends(require_org()),
) -> tuple[AuthContext, object]:
    if not auth.is_admin:
        raise HTTPException(status_code=403, detail="Admin-only endpoint")
    row = _repo.get(session_id)
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    if not auth.org_id or row.organization_id != auth.org_id:
        raise HTTPException(status_code=403, detail="Not allowed")
    return auth, row
