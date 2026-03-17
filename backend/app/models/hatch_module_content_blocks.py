"""
HatchModuleContentBlock Model - Maps to hatch_module_content_blocks table
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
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
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    module = relationship("HatchModule", back_populates="content_blocks")
