"""
Company DNA Model - Stores organization identity, ICP, and AI-generated insights for Hatch
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class CompanyDna(Base):
    __tablename__ = "company_dna"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id"),
        nullable=False,
        unique=True,
        index=True,
    )

    # Basic company info (pre-filled from Organization where possible)
    company_name = Column(String(255), nullable=False)
    industry = Column(String(255), nullable=True)
    company_size = Column(String(100), nullable=True)
    company_one_pager = Column(Text, nullable=True)
    company_description = Column(Text, nullable=True)
    company_website = Column(String(512), nullable=True)
    # Industry sector registry id (e.g. real_estate, saas_b2b, other:PropTech)
    sector_id = Column(String(128), nullable=True)

    # ICP / Prospect definition
    prospect_roles = Column(JSONB, nullable=True, default=list)
    icp_description = Column(Text, nullable=True)
    prospect_company_size_range = Column(String(100), nullable=True)

    # Sales methodology
    sales_methodology = Column(Text, nullable=True)

    # AI-generated fields (populated by /generate-insights endpoint)
    ai_generated_objections = Column(JSONB, nullable=True, default=list)
    ai_insights = Column(JSONB, nullable=True, default=dict)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    organization = relationship("Organization", back_populates="company_dna")
