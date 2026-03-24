"""
Notifications API — minimal endpoints used by the web app.

Persisted inbox TBD; these return safe defaults so clients do not 404.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.features.auth.routes import get_current_user

router = APIRouter()


@router.get("/unread-count")
async def unread_count(user=Depends(get_current_user)):
    """Unread notification count for sidebar badge. Returns 0 until inbox is stored."""
    _ = user
    return {"count": 0}
