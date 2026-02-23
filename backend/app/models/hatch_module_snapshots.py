"""
HatchModuleSnapshot Model - Maps to hatch_module_snapshots table.
Stores point-in-time snapshots of a module's metadata + content blocks
for version history and rollback.
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class HatchModuleSnapshot(Base):
    __tablename__ = "hatch_module_snapshots"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version_number = Column(Integer, nullable=False)
    trigger = Column(
        String(50), nullable=False
    )  # ai_edit, content_regeneration, manual, pre_restore
    label = Column(String(255), nullable=True)
    module_data = Column(JSONB, nullable=False, default=dict)
    content_blocks_data = Column(JSONB, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
