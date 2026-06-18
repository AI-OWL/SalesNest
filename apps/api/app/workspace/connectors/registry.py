"""Connector registry — O(1) lookup by provider id."""

from typing import Optional

from app.workspace.connectors.base import BaseWorkspaceConnector
from app.workspace.connectors.crm.followupboss import FollowUpBossConnector
from app.workspace.connectors.crm.hubspot import HubSpotConnector
from app.workspace.connectors.crm.salesforce import SalesforceConnector
from app.workspace.connectors.env import ConnectorEnv
from app.workspace.connectors.google.calendar import GoogleCalendarConnector
from app.workspace.connectors.google.chat import GoogleChatConnector
from app.workspace.connectors.google.drive import GoogleDriveConnector
from app.workspace.connectors.google.gmail import GoogleGmailConnector
from app.workspace.connectors.microsoft.outlook import OutlookConnector
from app.workspace.connectors.microsoft.teams import MicrosoftTeamsConnector
from app.workspace.connectors.slack.connector import SlackConnector

_GOOGLE_PROVIDERS = {
    "google_drive": GoogleDriveConnector,
    "google_gmail": GoogleGmailConnector,
    "google_calendar": GoogleCalendarConnector,
    "google_chat": GoogleChatConnector,
}

_CRM_PROVIDERS = {
    "hubspot": HubSpotConnector,
    "salesforce": SalesforceConnector,
    "followupboss": FollowUpBossConnector,
}


def get_connector(
    provider_id: str,
    *,
    google_client_id: str = "",
    google_client_secret: str = "",
    slack_client_id: str = "",
    slack_client_secret: str = "",
    microsoft_client_id: str = "",
    microsoft_client_secret: str = "",
    microsoft_tenant_id: str = "common",
    hubspot_client_id: str = "",
    hubspot_client_secret: str = "",
    salesforce_client_id: str = "",
    salesforce_client_secret: str = "",
    env: Optional[ConnectorEnv] = None,
) -> Optional[BaseWorkspaceConnector]:
    cfg = env or ConnectorEnv(
        google_client_id=google_client_id,
        google_client_secret=google_client_secret,
        slack_client_id=slack_client_id,
        slack_client_secret=slack_client_secret,
        microsoft_client_id=microsoft_client_id,
        microsoft_client_secret=microsoft_client_secret,
        microsoft_tenant_id=microsoft_tenant_id,
        hubspot_client_id=hubspot_client_id,
        hubspot_client_secret=hubspot_client_secret,
        salesforce_client_id=salesforce_client_id,
        salesforce_client_secret=salesforce_client_secret,
    )

    if provider_id in _GOOGLE_PROVIDERS:
        return _GOOGLE_PROVIDERS[provider_id](cfg.google_client_id, cfg.google_client_secret)
    if provider_id == "slack":
        return SlackConnector(cfg.slack_client_id, cfg.slack_client_secret)
    if provider_id == "outlook":
        return OutlookConnector(
            cfg.microsoft_client_id,
            cfg.microsoft_client_secret,
            tenant_id=cfg.microsoft_tenant_id,
        )
    if provider_id == "microsoft_teams":
        return MicrosoftTeamsConnector(
            cfg.microsoft_client_id,
            cfg.microsoft_client_secret,
            tenant_id=cfg.microsoft_tenant_id,
        )
    if provider_id == "hubspot":
        return HubSpotConnector(cfg.hubspot_client_id, cfg.hubspot_client_secret)
    if provider_id == "salesforce":
        return SalesforceConnector(cfg.salesforce_client_id, cfg.salesforce_client_secret)
    if provider_id == "followupboss":
        return FollowUpBossConnector()
    return None


def list_connector_ids() -> list[str]:
    return [
        "google_drive",
        "google_gmail",
        "google_calendar",
        "google_chat",
        "slack",
        "outlook",
        "microsoft_teams",
        "hubspot",
        "salesforce",
        "followupboss",
    ]
