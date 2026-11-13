"""
HatchModuleContentBlock Model - Maps to hatch_module_content_blocks table
"""

import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchModuleContentBlock(Base):
    __tablename__ = "hatch_module_content_blocks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # Block type string; allow longer screen-type names (e.g. activity_qualification_funnel)
    block_type = Column(String(64), nullable=False)
    order_index = Column(Integer, nullable=False, default=0)
    title = Column(String(255), nullable=True)
    content = Column(JSONB, nullable=True)
    provenance = Column(String(32), nullable=True)
    critical = Column(Boolean, nullable=False, default=False)
    status = Column(String(20), nullable=True)
    estimated_seconds = Column(Integer, nullable=True)
    objective_key = Column(String(128), nullable=True)
    source_ids = Column(JSONB, nullable=False, default=list)
    source_versions = Column(JSONB, nullable=False, default=dict)
    variants = Column(JSONB, nullable=False, default=list)
    harness_results = Column(JSONB, nullable=False, default=dict)
    lesson_key = Column(String(128), nullable=True)
    lesson_title = Column(String(255), nullable=True)
    sort_order = Column(Integer, nullable=True)
    required = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    module = relationship("HatchModule", back_populates="content_blocks")


HATCH_MODULE_CONTENT_BLOCK_TITLE_MAX_LEN = 255


def clamp_hatch_block_title(value: Optional[str]) -> Optional[str]:
    """Clamp block title to DB column length (VARCHAR(255)); LLM planner topics can be longer."""
    if value is None:
        return None
    s = str(value).strip()
    if not s:
        return None
    if len(s) <= HATCH_MODULE_CONTENT_BLOCK_TITLE_MAX_LEN:
        return s
    return s[:HATCH_MODULE_CONTENT_BLOCK_TITLE_MAX_LEN]
