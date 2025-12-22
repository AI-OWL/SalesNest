from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.organization_onboarding import OrganizationOnboarding


def require_onboarding_completed(
    db: Session = Depends(get_db),
):
    onboarding = (
        db.query(OrganizationOnboarding)
        .first()
    )

    if not onboarding or not onboarding.onboarding_completed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Onboarding not completed",
        )

    return onboarding
