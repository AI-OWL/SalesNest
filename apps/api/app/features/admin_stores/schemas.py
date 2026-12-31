from __future__ import annotations

from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class StoreOut(BaseModel):
    id: UUID
    name: str
    location: Optional[str] = None
    is_home: bool = False


class StoreListOut(BaseModel):
    stores: list[StoreOut]
    active_id: UUID
    can_add: bool
    max_stores: int


class StoreCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=2, max_length=120)
    city: Optional[str] = Field(default=None, max_length=120)
    region: Optional[str] = Field(default=None, max_length=120)


class StoreSelect(BaseModel):
    store_id: UUID
