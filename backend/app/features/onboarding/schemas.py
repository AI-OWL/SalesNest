from pydantic import BaseModel
from typing import Literal


class CompleteOnboardingPayload(BaseModel):
    organization_name: str
    industry: str
    what_they_sell: str
    selling_to: Literal["businesses", "consumers", "employees", "mixed"]
