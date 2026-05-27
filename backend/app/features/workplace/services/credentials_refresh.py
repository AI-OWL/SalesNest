"""Refresh OAuth tokens for workplace providers before sync."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from app.config import settings

from workplace_data.connectors import GoogleWorkplaceClient, MicrosoftWorkplaceClient

from app.features.workplace.persistence.data import WorkplaceData


def _parse_expires_at(creds: Dict[str, Any]) -> Optional[datetime]:
    raw = creds.get("expires_at")
    if not raw:
        return None
    if isinstance(raw, datetime):
        return raw if raw.tzinfo else raw.replace(tzinfo=timezone.utc)
    try:
        return datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
    except ValueError:
        return None


def _is_expired(creds: Dict[str, Any], *, skew_seconds: int = 120) -> bool:
    expires = _parse_expires_at(creds)
    if expires is None:
        return False
    return expires <= datetime.now(timezone.utc) + timedelta(seconds=skew_seconds)


async def ensure_fresh_credentials(
    data: WorkplaceData,
    *,
    organization_id: UUID,
    provider: str,
    creds: Dict[str, Any],
) -> Dict[str, Any]:
    """Return credentials dict, refreshing and persisting when expired."""
    if provider in ("gmail", "google_workspace"):
        if not _is_expired(creds):
            return creds
        refresh_token = creds.get("refresh_token")
        if not refresh_token:
            return creds
        token_data = await GoogleWorkplaceClient.refresh_access_token(
            client_id=settings.GOOGLE_CLIENT_ID,
            client_secret=settings.GOOGLE_CLIENT_SECRET,
            refresh_token=str(refresh_token),
        )
        updated = {**creds, **token_data}
        expires_in = int(token_data.get("expires_in") or 3600)
        updated["expires_at"] = (
            datetime.now(timezone.utc) + timedelta(seconds=expires_in)
        ).isoformat()
        await data.update_connection_credentials(
            organization_id=organization_id,
            provider=provider,
            credentials_dict=updated,
        )
        return updated

    if provider in ("outlook", "teams"):
        if not _is_expired(creds):
            return creds
        refresh_token = creds.get("refresh_token")
        if not refresh_token:
            return creds
        token_data = await MicrosoftWorkplaceClient.refresh_access_token(
            client_id=settings.MICROSOFT_CLIENT_ID,
            client_secret=settings.MICROSOFT_CLIENT_SECRET,
            refresh_token=str(refresh_token),
            tenant=settings.MICROSOFT_TENANT_ID or "common",
        )
        updated = {**creds, **token_data}
        expires_in = int(token_data.get("expires_in") or 3600)
        updated["expires_at"] = (
            datetime.now(timezone.utc) + timedelta(seconds=expires_in)
        ).isoformat()
        await data.update_connection_credentials(
            organization_id=organization_id,
            provider=provider,
            credentials_dict=updated,
        )
        return updated

    return creds
