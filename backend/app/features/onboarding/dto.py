from typing import Literal

from pydantic import BaseModel, Field


class OnboardingRequest(BaseModel):
    organization_name: str = Field(..., min_length=2)

    industry: Literal[
        "SaaS",
        "Real Estate",
        "Healthcare",
        "Finance",
        "Staffing",
        "Ecommerce",
        "Other",
    ]

    what_they_sell: str = Field(..., min_length=3)

    selling_to: Literal[
        "businesses",
        "consumers",
        "employees",
        "mixed",
    ]


class OnboardingResponse(BaseModel):
    success: bool
    onboarding_completed: bool


class OnboardingStatusResponse(BaseModel):
    completed: bool
