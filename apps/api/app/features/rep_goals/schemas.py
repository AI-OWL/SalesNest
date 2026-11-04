from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class RepMonthlyGoalOut(BaseModel):
    year: int
    month: int
    sales_amount: Decimal
    target_amount: Decimal
    exists: bool = Field(description="False when no row yet; values are defaults for the UI.")
    updated_at: Optional[datetime] = None


class RepMonthlySalesUpdate(BaseModel):
    sales_amount: Decimal = Field(ge=0)


class RepMonthlyTargetUpdate(BaseModel):
    target_amount: Decimal = Field(gt=0)


class TeamRepGoalRow(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    sales_amount: Decimal
    target_amount: Decimal
    exists: bool
    updated_at: Optional[datetime] = None


class TeamMonthlyGoalOut(BaseModel):
    year: int
    month: int
    sales_total: Decimal
    target_total: Decimal
    reps_reported: int
    reps_total: int
    rows: List[TeamRepGoalRow]


class TeamTargetItem(BaseModel):
    user_id: UUID
    target_amount: Decimal = Field(gt=0)


class TeamTargetsUpdate(BaseModel):
    targets: List[TeamTargetItem] = Field(min_length=1, max_length=500)
