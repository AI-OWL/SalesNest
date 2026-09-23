from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict, Optional

from sqlalchemy import Boolean, DateTime, Integer, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.features.platform_ops.db_base import Base


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    industry: Mapped[Optional[str]] = mapped_column(Text)
    settings: Mapped[Dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("timezone('utc'::text, now())")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("timezone('utc'::text, now())")
    )
    what_selling: Mapped[Optional[str]] = mapped_column(Text)
    team_size: Mapped[Optional[int]] = mapped_column(Integer)
    lead_acquisition_methods: Mapped[Optional[list]] = mapped_column(
        JSONB, server_default=text("'[]'::jsonb")
    )
    team_comparison_enabled: Mapped[Optional[bool]] = mapped_column(Boolean, default=True)
    hatch_enabled: Mapped[Optional[bool]] = mapped_column(Boolean, default=False)
    connection_method: Mapped[Optional[str]] = mapped_column(String)
    workspace_watch_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    workspace_watch_config: Mapped[Dict[str, Any]] = mapped_column(
        JSONB, server_default=text("'{}'::jsonb"), nullable=False
    )
