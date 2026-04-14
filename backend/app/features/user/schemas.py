from pydantic import BaseModel, Field


class IndustryContextRequest(BaseModel):
    industry_id: str = Field(..., min_length=1, max_length=64)


class IndustryContextResponse(BaseModel):
    industry_id: str
    industry_label: str | None = None
    detected_location: str | None = None
    industry_locked: bool = False
