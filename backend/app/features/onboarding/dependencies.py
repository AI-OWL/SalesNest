"""
Onboarding Dependencies - FastAPI dependency injection
"""

from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.dependencies import get_current_user
from app.models.profiles import Profile


def require_onboarding_completed(
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    user_id = str(user.id)

    profile = db.query(Profile).filter(Profile.id == user_id).first()

    if not profile or not profile.onboarding_completed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Onboarding not completed",
        )

    return profile
