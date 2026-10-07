"""Open House Practice tables. Users are profiles. Brokerages are organizations."""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID

from . import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Listing(Base):
    __tablename__ = "listings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    created_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    address = Column(Text, nullable=False)
    mls_id = Column(Text, nullable=True)
    feed_source = Column(Text, nullable=True)
    status = Column(String(32), nullable=False, default="unknown")
    open_house_authorized = Column(Boolean, nullable=False, default=False)
    last_verified_at = Column(DateTime(timezone=True), nullable=True)
    verification_source = Column(String(32), nullable=False)
    raw_feed_payload = Column(JSONB, nullable=True)
    override_actor_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    override_reason = Column(Text, nullable=True)
    upcoming_open_house_at = Column(DateTime(timezone=True), nullable=True)
    prep_notified_at = Column(DateTime(timezone=True), nullable=True)
    address_key = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)

    __table_args__ = (Index("ix_listings_org_created", "org_id", "created_at"),)


class ListingFact(Base):
    __tablename__ = "listing_facts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    listing_id = Column(
        UUID(as_uuid=True), ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    field_group = Column(String(32), nullable=False)
    field_key = Column(Text, nullable=False)
    field_value = Column(Text, nullable=True)
    source = Column(String(32), nullable=False)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    uploaded_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    visibility = Column(String(32), nullable=False, default="brief_visible")
    source_detail = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class ListingBrief(Base):
    __tablename__ = "briefs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    listing_id = Column(
        UUID(as_uuid=True), ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    version = Column(Integer, nullable=False)
    status = Column(String(16), nullable=False)
    generated_at = Column(DateTime(timezone=True), nullable=False, default=_now)
    snapshot_listing_facts = Column(JSONB, nullable=False, default=list)
    property_overview_text = Column(Text, nullable=False)
    area_overview_text = Column(Text, nullable=False)
    buyer_needs_text = Column(Text, nullable=False)
    questions_to_verify = Column(ARRAY(Text), nullable=False, default=list)


class OpenHouseScenario(Base):
    __tablename__ = "open_house_scenarios"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    listing_id = Column(
        UUID(as_uuid=True), ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    archetype = Column(String(64), nullable=False)
    paired_archetype = Column(String(64), nullable=True)
    focus_dimension = Column(String(64), nullable=True)
    visitor_goal = Column(Text, nullable=False)
    surface_concern = Column(Text, nullable=False)
    hidden_priority = Column(Text, nullable=False)
    factual_answer_boundaries = Column(ARRAY(Text), nullable=False, default=list)
    acceptable_next_steps = Column(ARRAY(Text), nullable=False, default=list)
    generated_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class RealVisitorNote(Base):
    """Feedback about a real person. Not an input to scenarios or scoring."""

    __tablename__ = "real_visitor_notes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    listing_id = Column(
        UUID(as_uuid=True), ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    agent_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    visitor_priorities = Column(Text, nullable=True)
    liked_features = Column(Text, nullable=True)
    concerns = Column(Text, nullable=True)
    property_fit_assessment = Column(Text, nullable=True)
    questions_to_research = Column(Text, nullable=True)
    representation_status = Column(String(32), nullable=False, default="unknown")
    preferred_contact_method = Column(String(16), nullable=False, default="none")
    consented_to_next_step = Column(Boolean, nullable=False, default=False)
    consent_detail = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class OpenHouseNextStep(Base):
    __tablename__ = "open_house_next_steps"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    note_id = Column(
        UUID(as_uuid=True), ForeignKey("real_visitor_notes.id", ondelete="CASCADE"), nullable=False
    )
    listing_id = Column(
        UUID(as_uuid=True), ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    agent_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    action = Column(Text, nullable=False)
    consent_detail = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class ListingStatusEvent(Base):
    __tablename__ = "listing_status_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    listing_id = Column(
        UUID(as_uuid=True), ForeignKey("listings.id", ondelete="CASCADE"), nullable=False
    )
    previous_status = Column(String(32), nullable=True)
    new_status = Column(String(32), nullable=False)
    verification_source = Column(String(32), nullable=False)
    eligible = Column(Boolean, nullable=False)
    reason = Column(Text, nullable=False)
    actor_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)
