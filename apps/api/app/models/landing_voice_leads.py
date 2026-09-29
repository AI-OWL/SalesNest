"""Visitors who verified email and mobile before a public practice call."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Integer, Text
from sqlalchemy.dialects.postgresql import UUID

from . import Base


class LandingVoiceLead(Base):
    __tablename__ = "landing_voice_leads"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(Text, nullable=False)
    phone_e164 = Column(Text, nullable=False)
    domain_id = Column(Text, nullable=False)
    domain_label = Column(Text, nullable=False)
    scenario_id = Column(Text, nullable=False)
    scenario_label = Column(Text, nullable=False)
    persona_id = Column(Text, nullable=False)
    buyer_name = Column(Text, nullable=False)
    buyer_title = Column(Text, nullable=True)
    buyer_gender = Column(Text, nullable=True)
    opening_line = Column(Text, nullable=True)
    fallback_line = Column(Text, nullable=True)
    system_prompt = Column(Text, nullable=True)
    status = Column(Text, nullable=False, default="pending")
    email_code_hash = Column(Text, nullable=True)
    phone_code_hash = Column(Text, nullable=True)
    code_expires_at = Column(DateTime(timezone=True), nullable=True)
    verify_attempts = Column(Integer, nullable=False, default=0)
    resend_count = Column(Integer, nullable=False, default=0)
    last_code_sent_at = Column(DateTime(timezone=True), nullable=True)
    email_verified_at = Column(DateTime(timezone=True), nullable=True)
    phone_verified_at = Column(DateTime(timezone=True), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    session_token_hash = Column(Text, nullable=True)
    session_expires_at = Column(DateTime(timezone=True), nullable=True)
    captured_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    call_started_at = Column(DateTime(timezone=True), nullable=True)
    call_ended_at = Column(DateTime(timezone=True), nullable=True)
    email_delivered = Column(Boolean, nullable=False, default=False)
    sms_delivered = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
