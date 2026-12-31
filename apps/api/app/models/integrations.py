"""Unified integrations platform models — matches live org_id tables."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    FetchedValue,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID

from . import Base


class IntegrationCatalog(Base):
    __tablename__ = "integration_catalog"

    provider = Column(String(64), primary_key=True)
    name = Column(String(128), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(64), nullable=False)
    auth_scope = Column(String(32), nullable=False)
    auth_type = Column(String(32), nullable=False)
    engine = Column(String(32), nullable=False, default="none")
    engine_provider = Column(String(64), nullable=True)
    capabilities = Column(ARRAY(Text), nullable=False, default=list)
    sort_order = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class Integration(Base):
    __tablename__ = "integrations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    provider = Column(String(64), nullable=False)
    auth_scope = Column(String(32), nullable=False)
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=True
    )
    connected_by = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    status = Column(String(32), nullable=False, default="connected")
    encrypted_credentials = Column(Text, nullable=True)
    encrypted_webhook_secret = Column(Text, nullable=True)
    external_account_id = Column(Text, nullable=True)
    config_json = Column(JSONB, nullable=False, default=dict)
    last_synced_at = Column(DateTime(timezone=True), nullable=True)
    last_health_check_at = Column(DateTime(timezone=True), nullable=True)
    error_message = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class IntegrationWebhookEvent(Base):
    __tablename__ = "integration_webhook_events"
    __table_args__ = (
        UniqueConstraint(
            "org_id",
            "provider",
            "external_event_id",
            name="integration_webhook_events_org_id_provider_external_event_i_key",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    integration_id = Column(
        UUID(as_uuid=True), ForeignKey("integrations.id", ondelete="SET NULL"), nullable=True
    )
    provider = Column(String(64), nullable=False)
    external_event_id = Column(String(512), nullable=False)
    event_type = Column(String(128), nullable=False)
    payload_json = Column(JSONB, nullable=False, default=dict)
    status = Column(String(32), nullable=False, default="received")
    error_message = Column(String, nullable=True)
    attempts = Column(SmallInteger, nullable=False, default=0)
    received_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    claimed_at = Column(DateTime(timezone=True), nullable=True)
    processed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), FetchedValue(), nullable=True)


class McpApiKey(Base):
    __tablename__ = "mcp_api_keys"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    name = Column(String(128), nullable=False)
    key_prefix = Column(String(24), nullable=False)
    key_hash = Column(String(64), nullable=False, unique=True)
    scopes = Column(String(16), nullable=False, default="read_only")
    role_scope = Column(String(16), nullable=False)
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class IntegrationOAuthState(Base):
    __tablename__ = "integration_oauth_states"

    state_token = Column(String(128), primary_key=True)
    org_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    user_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False
    )
    provider = Column(String(64), nullable=False)
    redirect_uri = Column(Text, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    consumed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
