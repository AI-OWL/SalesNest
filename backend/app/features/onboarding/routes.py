from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.profiles import Profile
from app.models.organizations import Organization
from app.features.auth.dependencies import get_current_user
from app.features.onboarding.schemas import CompleteOnboardingPayload

router = APIRouter()

@router.get("/status")
def onboarding_status(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    # Supabase user id is always in `sub`
    user_id = user.get("sub")

    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid user payload")

    profile = db.query(Profile).filter(Profile.id == user_id).first()

    return {
        "completed": bool(profile and profile.onboarding_completed)
    }

@router.post("/complete")
def complete_onboarding(
    payload: CompleteOnboardingPayload,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    user_id = user["sub"]

    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    organization = Organization(
        name=payload.organization_name
    )

    db.add(organization)
    db.flush()

    profile.organization_id = organization.id
    profile.role = "owner"
    profile.onboarding_completed = True

    db.commit()

    return {"success": True}
