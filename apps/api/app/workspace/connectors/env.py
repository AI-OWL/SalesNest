"""Shared OAuth client credentials for workspace connectors."""

from __future__ import annotations

from dataclasses import dataclass

from app.config import settings


@dataclass(frozen=True)
class ConnectorEnv:
    google_client_id: str = ""
    google_client_secret: str = ""
    slack_client_id: str = ""
    slack_client_secret: str = ""
    microsoft_client_id: str = ""
    microsoft_client_secret: str = ""
    microsoft_tenant_id: str = "common"
    hubspot_client_id: str = ""
    hubspot_client_secret: str = ""
    salesforce_client_id: str = ""
    salesforce_client_secret: str = ""

    @classmethod
    def from_settings(cls) -> "ConnectorEnv":
        return cls(
            google_client_id=settings.GOOGLE_CLIENT_ID,
            google_client_secret=settings.GOOGLE_CLIENT_SECRET,
            slack_client_id=settings.SLACK_CLIENT_ID,
            slack_client_secret=settings.SLACK_CLIENT_SECRET,
            microsoft_client_id=settings.MICROSOFT_CLIENT_ID,
            microsoft_client_secret=settings.MICROSOFT_CLIENT_SECRET,
            microsoft_tenant_id=settings.MICROSOFT_TENANT_ID or "common",
            hubspot_client_id=settings.HUBSPOT_CLIENT_ID,
            hubspot_client_secret=settings.HUBSPOT_CLIENT_SECRET,
            salesforce_client_id=settings.SALESFORCE_CLIENT_ID,
            salesforce_client_secret=settings.SALESFORCE_CLIENT_SECRET,
        )
