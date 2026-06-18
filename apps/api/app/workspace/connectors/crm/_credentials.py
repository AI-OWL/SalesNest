"""Convert between CRM credentials and workspace connector credentials."""

from __future__ import annotations

from app.features.crm.providers.base import CRMCredentials
from app.workspace.contracts import ConnectorCredentials


def crm_to_connector(credentials: CRMCredentials, *, provider: str) -> ConnectorCredentials:
    extra = dict(credentials.extra or {})
    if credentials.api_key:
        extra["api_key"] = credentials.api_key
    if credentials.instance_url:
        extra["instance_url"] = credentials.instance_url
    return ConnectorCredentials(
        access_token=credentials.access_token or credentials.api_key,
        refresh_token=credentials.refresh_token,
        expires_at=credentials.expires_at,
        extra=extra,
    )


def connector_to_crm(credentials: ConnectorCredentials) -> CRMCredentials:
    extra = dict(credentials.extra or {})
    api_key = extra.pop("api_key", None) or (
        credentials.access_token
        if not credentials.refresh_token and not credentials.expires_at
        else None
    )
    instance_url = extra.pop("instance_url", None)
    return CRMCredentials(
        access_token=(
            credentials.access_token
            if credentials.refresh_token or credentials.expires_at
            else None
        ),
        refresh_token=credentials.refresh_token,
        expires_at=credentials.expires_at,
        api_key=api_key,
        instance_url=instance_url,
        extra=extra,
    )
