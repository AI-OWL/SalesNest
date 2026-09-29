"""
Company Information Model - Stores organization identity, ICP, and AI-generated insights for Hatch
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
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

    # ICP / Prospect definition
    prospect_roles = Column(JSONB, nullable=True, default=list)
    icp_description = Column(Text, nullable=True)
    prospect_company_size_range = Column(String(100), nullable=True)

    # Sales methodology
    sales_methodology = Column(Text, nullable=True)

    # AI-generated fields (populated by /generate-insights endpoint)
    ai_generated_objections = Column(JSONB, nullable=True, default=list)
    ai_insights = Column(JSONB, nullable=True, default=dict)

    # SalesNest module-generation DNA (see migrations/company_dna_salesnest_profile.sql)
    product_description = Column(Text, nullable=True)
    value_propositions = Column(JSONB, nullable=True, default=list)
    icp_profile = Column(JSONB, nullable=True, default=dict)
    objections_profile = Column(JSONB, nullable=True, default=list)
    competitors_profile = Column(JSONB, nullable=True, default=list)
    pricing_context = Column(Text, nullable=True)
    deal_size_avg = Column(Integer, nullable=True)
    sales_cycle_days = Column(Integer, nullable=True)
    winning_patterns = Column(Text, nullable=True)
    call_summary = Column(Text, nullable=True)
    health_scores = Column(JSONB, nullable=True, default=dict)
    source_files = Column(JSONB, nullable=True, default=list)
    dna_built_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    organization = relationship("Organization", back_populates="company_dna")
