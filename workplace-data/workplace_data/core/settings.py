"""OAuth and provider configuration (env-based; no FastAPI dependency)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache


@dataclass(frozen=True)
class WorkplaceOAuthSettings:
    slack_client_id: str = ""
    slack_client_secret: str = ""
    slack_redirect_uri: str = ""
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = ""
    google_gmail_redirect_uri: str = ""
    google_workspace_redirect_uri: str = ""
    microsoft_client_id: str = ""
    microsoft_client_secret: str = ""
    microsoft_tenant_id: str = "common"
    microsoft_redirect_uri: str = ""
    microsoft_outlook_redirect_uri: str = ""
    microsoft_teams_redirect_uri: str = ""


@lru_cache(maxsize=1)
def get_oauth_settings() -> WorkplaceOAuthSettings:
    return WorkplaceOAuthSettings(
        slack_client_id=(os.environ.get("SLACK_CLIENT_ID") or "").strip(),
        slack_client_secret=(os.environ.get("SLACK_CLIENT_SECRET") or "").strip(),
        slack_redirect_uri=(os.environ.get("SLACK_REDIRECT_URI") or "").strip(),
        google_client_id=(os.environ.get("GOOGLE_CLIENT_ID") or "").strip(),
        google_client_secret=(os.environ.get("GOOGLE_CLIENT_SECRET") or "").strip(),
        google_redirect_uri=(os.environ.get("GOOGLE_REDIRECT_URI") or "").strip(),
        google_gmail_redirect_uri=(os.environ.get("GOOGLE_GMAIL_REDIRECT_URI") or "").strip(),
        google_workspace_redirect_uri=(
            os.environ.get("GOOGLE_WORKSPACE_REDIRECT_URI") or ""
        ).strip(),
        microsoft_client_id=(os.environ.get("MICROSOFT_CLIENT_ID") or "").strip(),
        microsoft_client_secret=(os.environ.get("MICROSOFT_CLIENT_SECRET") or "").strip(),
        microsoft_tenant_id=(os.environ.get("MICROSOFT_TENANT_ID") or "common").strip(),
        microsoft_redirect_uri=(os.environ.get("MICROSOFT_REDIRECT_URI") or "").strip(),
        microsoft_outlook_redirect_uri=(
            os.environ.get("MICROSOFT_OUTLOOK_REDIRECT_URI") or ""
        ).strip(),
        microsoft_teams_redirect_uri=(
            os.environ.get("MICROSOFT_TEAMS_REDIRECT_URI") or ""
        ).strip(),
    )
