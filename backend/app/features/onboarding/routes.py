from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.onboarding.dto import OnboardingRequest, OnboardingResponse
from app.features.onboarding.engine import complete_onboarding
from app.features.auth.routes import get_current_user

router = APIRouter()


@router.post("/complete", response_model=OnboardingResponse)
def complete_org_onboarding(
    payload: OnboardingRequest,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    
    user_id = user.id

    complete_onboarding(
        db=db,
        user_id=user_id,
        payload=payload,
    )

    return {
        "success": True,
        "onboarding_completed": True,
    }
