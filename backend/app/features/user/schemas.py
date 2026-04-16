from typing import Optional

from pydantic import BaseModel, Field


class IndustryContextRequest(BaseModel):
    industry_id: str = Field(..., min_length=1, max_length=64)


class IndustryContextResponse(BaseModel):
    industry_id: str
    industry_label: Optional[str] = None
    detected_location: Optional[str] = None
    industry_locked: bool = False
