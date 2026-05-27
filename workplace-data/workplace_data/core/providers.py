"""Workplace provider registry and OAuth metadata."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List

from .settings import WorkplaceOAuthSettings, get_oauth_settings


@dataclass(frozen=True)
class WorkplaceProviderSpec:
    id: str
    name: str
    auth_family: str  # slack | google | microsoft
    config_key: str
    config_label: str


PROVIDER_SPECS: Dict[str, WorkplaceProviderSpec] = {
    "slack": WorkplaceProviderSpec(
        id="slack",
        name="Slack",
        auth_family="slack",
        config_key="allowlisted_channels",
        config_label="Slack channel IDs",
    ),
    "gmail": WorkplaceProviderSpec(
        id="gmail",
        name="Gmail",
        auth_family="google",
        config_key="allowlisted_labels",
        config_label="Gmail label IDs (e.g. INBOX, SENT)",
    ),
    "google_workspace": WorkplaceProviderSpec(
        id="google_workspace",
        name="Google Workspace",
        auth_family="google",
        config_key="allowlisted_labels",
        config_label="Mailbox label IDs (e.g. INBOX)",
    ),
    "outlook": WorkplaceProviderSpec(
        id="outlook",
        name="Microsoft Outlook",
        auth_family="microsoft",
        config_key="allowlisted_mail_folders",
        config_label="Outlook folder IDs (e.g. inbox)",
    ),
    "teams": WorkplaceProviderSpec(
        id="teams",
        name="Microsoft Teams",
        auth_family="microsoft",
        config_key="allowlisted_team_channels",
        config_label="Team channels as teamId:channelId",
    ),
}


def list_provider_ids() -> List[str]:
    return list(PROVIDER_SPECS.keys())


def get_provider_spec(provider: str) -> WorkplaceProviderSpec:
    spec = PROVIDER_SPECS.get(provider)
    if not spec:
        raise ValueError(f"Unknown workplace provider: {provider}")
    return spec


def is_provider_configured(provider: str, settings: WorkplaceOAuthSettings | None = None) -> bool:
    s = settings or get_oauth_settings()
    if provider == "slack":
        return bool(s.slack_client_id and s.slack_client_secret)
    if provider in ("gmail", "google_workspace"):
        return bool(s.google_client_id and s.google_client_secret)
    if provider in ("outlook", "teams"):
        return bool(s.microsoft_client_id and s.microsoft_client_secret)
    return False


def oauth_redirect_uri(provider: str, settings: WorkplaceOAuthSettings | None = None) -> str:
    s = settings or get_oauth_settings()
    if provider == "slack":
        return s.slack_redirect_uri
    if provider == "gmail":
        return s.google_gmail_redirect_uri or s.google_redirect_uri
    if provider == "google_workspace":
        return s.google_workspace_redirect_uri or s.google_redirect_uri
    if provider == "outlook":
        return s.microsoft_outlook_redirect_uri or s.microsoft_redirect_uri
    if provider == "teams":
        return s.microsoft_teams_redirect_uri or s.microsoft_redirect_uri
    return ""
