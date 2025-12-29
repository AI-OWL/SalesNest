import uuid
from datetime import datetime
from sqlalchemy.orm import Session

from app.models.organizations import Organization
from app.models.organization_onboarding import OrganizationOnboarding
from app.features.onboarding.dto import OnboardingRequest


def complete_onboarding(
    db: Session,
    user_id: str,
    payload: OnboardingRequest,
):
    # 1️⃣ Create organization
    organization = Organization(
        id=uuid.uuid4(),
        name=payload.organization_name,
        industry=payload.industry,
        settings={
            "what_they_sell": payload.what_they_sell,
            "selling_to": payload.selling_to,
        },
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )

    db.add(organization)
    db.flush()  # ensures organization.id is available

    # 2️⃣ Mark onboarding completed
    onboarding = OrganizationOnboarding(
        organization_id=organization.id,
        user_id=user_id,
        completed=True,
        completed_at=datetime.utcnow(),
    )

    

    db.add(onboarding)
    db.commit()

    return organization

def get_onboarding_status(
    db: Session,
    organization_id,
) -> bool:
    record = (
        db.query(OrganizationOnboarding)
        .filter(
            OrganizationOnboarding.organization_id == organization_id,
            OrganizationOnboarding.completed == True,
        )
        .first()
    )

    return record is not None