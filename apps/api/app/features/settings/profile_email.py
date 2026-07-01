"""Resolve the canonical email for a profile (matches Team roster display)."""

from __future__ import annotations

import logging

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.models.profiles import Profile

logger = logging.getLogger(__name__)


def resolve_profile_email(db: Session, profile: Profile) -> str:
    """
    Prefer profiles.email when set; otherwise fall back to auth.users for Supabase.

    Team roster and analytics should use the same resolution so counts and contact
    details stay consistent across Workspace, Team, and Analytics.
    """
    email = (profile.email or "").strip()
    if email:
        return email
    if settings.DB_MODE != "supabase":
        return ""
    try:
        row = db.execute(
            text("SELECT email FROM auth.users WHERE id = CAST(:uid AS uuid) LIMIT 1"),
            {"uid": str(profile.id)},
        ).fetchone()
        if row and row[0]:
            return str(row[0]).strip()
    except Exception as exc:
        logger.debug("auth.users email lookup failed for %s: %s", profile.id, exc)
    return ""
