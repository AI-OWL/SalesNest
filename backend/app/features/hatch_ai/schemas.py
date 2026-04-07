from typing import List, Literal, Optional, Union

from pydantic import BaseModel, Field


class EnrichCompanyRequest(BaseModel):
    website: Optional[str] = None
    company_name: str = Field(..., min_length=1, max_length=255)


class NewsItem(BaseModel):
    title: str = ""
    url: str = ""
    summary: str = ""


class EnrichCompanyResponse(BaseModel):
    description: str = ""
    value_props: str = ""
    recent_news: List[NewsItem] = Field(default_factory=list)
    risk_signals: List[str] = Field(default_factory=list)
    raw_summary: str = ""


class ImproveTextRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=50000)
    context: str = Field(default="", max_length=8000)


class ImproveTextResponse(BaseModel):
    improved: str


class InsightsRequest(BaseModel):
    pass  # org from auth


class InsightCard(BaseModel):
    type: Literal["warning", "success", "info"] = "info"
    headline: str
    explanation: str
    suggested_action: Optional[str] = None
    target_module_id: Optional[str] = None


class InsightsResponse(BaseModel):
    insights: List[InsightCard] = Field(default_factory=list)


class RepAnalysisRequest(BaseModel):
    user_id: str = Field(..., min_length=1)


class RepAnalysisResponse(BaseModel):
    strengths: List[str] = Field(default_factory=list)
    growth_areas: List[str] = Field(default_factory=list)
    recommendations: List[str] = Field(default_factory=list)


class ResearchCompanyDnaResponse(BaseModel):
    task_id: str


class ResearchCompanyDnaStatusResponse(BaseModel):
    status: Union[
        Literal["pending"],
        Literal["running"],
        Literal["complete"],
        Literal["failed"],
    ]
    progress_pct: int = 0
    error: Optional[str] = None
    generated_at: Optional[str] = None
