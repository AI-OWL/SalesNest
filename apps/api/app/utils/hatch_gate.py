"""
Hatch Gate Utility - Check if a user is gated by Hatch onboarding
"""

from sqlalchemy.orm import Session

from app.models.profiles import Profile


def is_hatch_gated(user_id: str, db: Session) -> bool:
    """Check if a user has hatch_required=True, meaning they must complete Hatch first."""
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if not profile:
        return False
    return bool(profile.hatch_required)
