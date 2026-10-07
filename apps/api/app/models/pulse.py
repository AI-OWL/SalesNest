"""Pulse tables. Industry comes from company_dna. Dealerships are organizations."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, DateTime, Float, ForeignKey, Index, Text, text
from sqlalchemy.dialects.postgresql import UUID

from . import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class MarketPulseItem(Base):
    __tablename__ = "market_pulse_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    industry = Column(Text, nullable=False)
    headline = Column(Text, nullable=False)
    summary = Column(Text, nullable=False)
    category = Column(Text, nullable=False)
    source_url = Column(Text, nullable=False)
    source_name = Column(Text, nullable=True)
    retrieved_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    published_at = Column(DateTime(timezone=True), nullable=True)
    relevance_score = Column(Float, nullable=False)
    removed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "length(btrim(source_url)) > 0", name="market_pulse_items_source_url_present"
        ),
        CheckConstraint(
            "category IN ('rate_price', 'competitor', 'regulatory', 'sentiment_news', 'seasonal_demand')",
            name="market_pulse_items_category_check",
        ),
        Index("ix_market_pulse_industry_published", "industry", "published_at"),
    )


class StorePulseItem(Base):
    __tablename__ = "store_pulse_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dealership_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    headline = Column(Text, nullable=False)
    summary = Column(Text, nullable=False)
    category = Column(Text, nullable=False)
    source_type = Column(Text, nullable=False)
    source_ref_id = Column(UUID(as_uuid=True), nullable=True)
    computed_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    removed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint(
            "category IN ('objection_trend', 'whats_working', 'inventory_promo', 'floor_activity', 'team_momentum')",
            name="store_pulse_items_category_check",
        ),
        CheckConstraint(
            "source_type IN ('call_capture', 'outcome_graph', 'floor_feed', 'inventory_system', 'kpi_rollup')",
            name="store_pulse_items_source_type_check",
        ),
        Index("ix_store_pulse_dealership_computed", "dealership_id", "computed_at"),
    )


class CompanyNewsItem(Base):
    """News about one organization: its brand, its competitors, or the store itself."""

    __tablename__ = "company_news_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    lens = Column(Text, nullable=False)
    subject = Column(Text, nullable=False)
    headline = Column(Text, nullable=False)
    summary = Column(Text, nullable=False, default="")
    source_url = Column(Text, nullable=False)
    source_name = Column(Text, nullable=True)
    published_at = Column(DateTime(timezone=True), nullable=True)
    sort_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    retrieved_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    removed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)

    __table_args__ = (
        CheckConstraint("lens IN ('brand', 'competitor', 'local')", name="company_news_lens_check"),
        CheckConstraint(
            "length(btrim(subject)) BETWEEN 1 AND 200", name="company_news_subject_present"
        ),
        CheckConstraint("length(btrim(headline)) > 0", name="company_news_headline_present"),
        CheckConstraint("length(btrim(source_url)) > 0", name="company_news_source_url_present"),
        Index("ux_company_news_org_url", "organization_id", "source_url", unique=True),
        Index(
            "ix_company_news_org_lens_sort",
            "organization_id",
            "lens",
            "sort_at",
            "id",
            postgresql_where=text("removed_at IS NULL"),
        ),
    )


class PulseRawIngestion(Base):
    __tablename__ = "pulse_raw_ingestion"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    industry = Column(Text, nullable=False)
    source_name = Column(Text, nullable=True)
    raw_title = Column(Text, nullable=False)
    raw_excerpt = Column(Text, nullable=False, default="")
    raw_url = Column(Text, nullable=False)
    fetched_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    used_in_item_id = Column(
        UUID(as_uuid=True), ForeignKey("market_pulse_items.id", ondelete="SET NULL"), nullable=True
    )
