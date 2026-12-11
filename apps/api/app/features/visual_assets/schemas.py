"""Visual asset API contracts."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

AssetKind = Literal["product", "scene"]


class VisualMediaOut(BaseModel):
    name: str
    kind: Literal["image", "video", "model"]
    content_type: str
    bytes: int
    label: str = ""


class HotspotIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: Optional[str] = Field(default=None, max_length=60)
    label: str = Field(min_length=2, max_length=80)
    body: str = Field(min_length=1, max_length=600)
    source: str = Field(default="", max_length=400)
    approved: bool = False
    position: Optional[List[float]] = Field(default=None, min_length=3, max_length=3)
    imageIndex: Optional[int] = Field(default=None, ge=0)


class HotspotOut(HotspotIn):
    grounded: bool = False


class VisualAssetCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    kind: AssetKind = "product"
    course_id: Optional[UUID] = None
    # Extracted text from the uploaded documents (any length; trimmed server-side).
    source_text: str = Field(default="", max_length=400_000)


class VisualAssetUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    source_text: Optional[str] = Field(default=None, max_length=400_000)
    hotspots: Optional[List[HotspotIn]] = Field(default=None, max_length=10)


class LinkCourseRequest(BaseModel):
    course_id: UUID
    # Attach automatically once the course lessons and the model are both ready.
    auto_attach: bool = True


class ApproveRequest(BaseModel):
    # 3d = generate (or use uploaded model); images = labeled photos fallback.
    mode: Literal["3d", "images"] = "3d"
    allow_rough_preview: bool = False


class ImportUrlRequest(BaseModel):
    url: str = Field(min_length=12, max_length=2000)


class AttachRequest(BaseModel):
    course_id: UUID
    module_id: Optional[UUID] = None


class AttachResult(BaseModel):
    lessons_updated: int = 0
    lessons_skipped: int = 0


class VisualAssetOut(BaseModel):
    id: UUID
    kind: AssetKind
    title: str
    status: str
    course_id: Optional[UUID] = None
    media: List[VisualMediaOut] = []
    analysis: Optional[Dict[str, Any]] = None
    hotspots: List[HotspotOut] = []
    generation: Dict[str, Any] = {}
    model_name: Optional[str] = None
    model_format: Optional[str] = None
    attach_state: str = "none"
    has_source_text: bool = False
    providers: List[str] = []
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class VisualAssetListResponse(BaseModel):
    assets: List[VisualAssetOut]
