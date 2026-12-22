"""Visual learning assets (product 3D models, scenes, labeled photos)."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class HatchVisualAsset(Base):
    __tablename__ = "hatch_visual_assets"
    __table_args__ = (
        Index("ix_hatch_visual_assets_org_created", "organization_id", "created_at"),
        Index("ix_hatch_visual_assets_course", "course_id"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    # product | scene
    kind = Column(String(16), nullable=False, default="product")
    title = Column(String(200), nullable=False)
    # draft | analyzing | analyzed | queued | generating | ready | failed
    status = Column(String(20), nullable=False, default="draft")
    # [{name, kind: image|video|model, content_type, bytes, label}]
    media = Column(JSONB, nullable=False, default=list)
    source_text = Column(Text, nullable=True)
    analysis = Column(JSONB, nullable=True)
    hotspots = Column(JSONB, nullable=False, default=list)
    # {provider, pipeline, external_id, progress, attempts, error, started_at, finished_at, credits}
    generation = Column(JSONB, nullable=False, default=dict)
    model_name = Column(String(80), nullable=True)
    # glb | ply | images
    model_format = Column(String(16), nullable=True)
    # none | pending | done — auto-attach to the linked course's lessons once both are ready
    attach_state = Column(String(16), nullable=False, default="none")
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )
