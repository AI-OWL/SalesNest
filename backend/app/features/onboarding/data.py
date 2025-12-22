from sqlalchemy.orm import Session
from app.models.organization_onboarding import OrganizationOnboarding
from typing import Optional


def get_onboarding_by_org_id(
    db: Session,
    organization_id: str
) -> Optional[OrganizationOnboarding]:
    return (
        db.query(OrganizationOnboarding)
        .filter(OrganizationOnboarding.organization_id == organization_id)
        .first()
    )


def create_onboarding(
    db: Session,
    organization_id: str,
    industry: str,
    product_type: str,
    target_audience: str,
    sales_motion: str,
) -> OrganizationOnboarding:
    onboarding = OrganizationOnboarding(
        organization_id=organization_id,
        industry=industry,
        product_type=product_type,
        target_audience=target_audience,
        sales_motion=sales_motion,
        onboarding_completed=True,
    )
    db.add(onboarding)
    db.commit()
    db.refresh(onboarding)
    return onboarding


def update_onboarding(
    db: Session,
    onboarding: OrganizationOnboarding,
    industry: str,
    product_type: str,
    target_audience: str,
    sales_motion: str,
) -> OrganizationOnboarding:
    onboarding.industry = industry
    onboarding.product_type = product_type
    onboarding.target_audience = target_audience
    onboarding.sales_motion = sales_motion
    onboarding.onboarding_completed = True

    db.commit()
    db.refresh(onboarding)
    return onboarding
