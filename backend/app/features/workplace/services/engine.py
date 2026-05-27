"""Business logic for workplace ingestion feature."""

from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode
from uuid import UUID

from app.config import settings

from workplace_data.connectors import GoogleWorkplaceClient, MicrosoftWorkplaceClient, SlackClient
from workplace_data.core.providers import (
    get_provider_spec,
    is_provider_configured,
    list_provider_ids,
    oauth_redirect_uri,
)

from app.features.workplace.dto import WorkplaceDiscoveryItem, WorkplaceProviderItem
from app.features.workplace.persistence.data import WorkplaceData
from app.features.workplace.persistence.intelligence_data import WorkplaceIntelligenceData
from app.features.workplace.sqs.ingestion_sqs import (
    enqueue_workplace_ingestion_job,
    workplace_ingestion_sqs_enabled,
)
from app.features.workplace.sqs.intelligence_sqs import enqueue_intelligence_job, intelligence_sqs_enabled

from .credentials_refresh import ensure_fresh_credentials
from .sync_providers import (
    sync_google_mail_connection,
    sync_outlook_connection,
    sync_slack_connection,
    sync_teams_connection,
)

logger = logging.getLogger(__name__)

GOOGLE_SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/userinfo.email",
]
OUTLOOK_SCOPES = [
    "https://graph.microsoft.com/Mail.Read",
    "https://graph.microsoft.com/User.Read",
    "offline_access",
]
TEAMS_SCOPES = [
    "https://graph.microsoft.com/ChannelMessage.Read.All",
    "https://graph.microsoft.com/Team.ReadBasic.All",
    "https://graph.microsoft.com/User.Read",
    "offline_access",
]


def _with_expires_at(credentials_dict: Dict[str, Any]) -> Dict[str, Any]:
    if credentials_dict.get("expires_at"):
        return credentials_dict
    expires_in = credentials_dict.get("expires_in")
    if not expires_in:
        return credentials_dict
    out = dict(credentials_dict)
    out["expires_at"] = (
        datetime.now(timezone.utc) + timedelta(seconds=int(expires_in))
    ).isoformat()
    return out


class WorkplaceEngine:
    def __init__(self):
        self.data = WorkplaceData()

    async def list_providers(self) -> List[WorkplaceProviderItem]:
        items: List[WorkplaceProviderItem] = []
        for provider_id in list_provider_ids():
            spec = get_provider_spec(provider_id)
            items.append(
                WorkplaceProviderItem(
                    id=spec.id,
                    name=spec.name,
                    oauth_supported=True,
                    configured=is_provider_configured(provider_id),
                )
            )
        return items

    async def list_connections(self, organization_id: UUID):
        return await self.data.list_connections(organization_id)

    async def get_oauth_url(self, *, provider: str, organization_id: UUID, user_id: UUID) -> Dict[str, str]:
        spec = get_provider_spec(provider)
        if not is_provider_configured(provider):
            raise ValueError(f"{spec.name} OAuth is not configured")

        redirect_uri = oauth_redirect_uri(provider)
        if not redirect_uri:
            raise ValueError(f"Missing redirect URI for {provider}")

        state = secrets.token_urlsafe(32)
        await self.data.save_oauth_state(
            state=state,
            payload={
                "organization_id": str(organization_id),
                "user_id": str(user_id),
                "provider": provider,
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        )

        if spec.auth_family == "slack":
            scopes = "channels:read,channels:history,users:read,users:read.email"
            query = urlencode(
                {
                    "client_id": settings.SLACK_CLIENT_ID,
                    "scope": scopes,
                    "state": state,
                    "redirect_uri": redirect_uri,
                }
            )
            url = f"https://slack.com/oauth/v2/authorize?{query}"
        elif spec.auth_family == "google":
            url = GoogleWorkplaceClient.build_oauth_url(
                client_id=settings.GOOGLE_CLIENT_ID,
                redirect_uri=redirect_uri,
                state=state,
                scopes=GOOGLE_SCOPES,
            )
        elif spec.auth_family == "microsoft":
            scopes = OUTLOOK_SCOPES if provider == "outlook" else TEAMS_SCOPES
            url = MicrosoftWorkplaceClient.build_oauth_url(
                client_id=settings.MICROSOFT_CLIENT_ID,
                redirect_uri=redirect_uri,
                state=state,
                scopes=scopes,
                tenant=settings.MICROSOFT_TENANT_ID or "common",
            )
        else:
            raise ValueError(f"Unsupported auth family: {spec.auth_family}")

        return {"url": url, "state": state}

    async def get_slack_oauth_url(self, organization_id: UUID, user_id: UUID) -> Dict[str, str]:
        return await self.get_oauth_url(provider="slack", organization_id=organization_id, user_id=user_id)

    async def handle_oauth_callback(self, *, provider: str, state: str, code: str) -> Dict[str, Any]:
        spec = get_provider_spec(provider)
        state_data = await self.data.pop_oauth_state(state)
        if not state_data or state_data.get("provider") != provider:
            raise ValueError("Invalid or expired OAuth state")

        org_id = UUID(state_data["organization_id"])
        user_id = UUID(state_data["user_id"])
        redirect_uri = oauth_redirect_uri(provider)

        credentials_dict: Dict[str, Any]
        scopes: List[str]

        if spec.auth_family == "slack":
            client = SlackClient(access_token="")
            token_data = await client.exchange_code(
                client_id=settings.SLACK_CLIENT_ID,
                client_secret=settings.SLACK_CLIENT_SECRET,
                code=code,
                redirect_uri=redirect_uri,
            )
            access_token = token_data.get("access_token")
            if not access_token:
                raise ValueError("Slack OAuth response missing access token")
            scopes = str(token_data.get("scope") or "").split(",") if token_data.get("scope") else []
            credentials_dict = {
                "access_token": access_token,
                "scope": token_data.get("scope"),
                "bot_user_id": token_data.get("bot_user_id"),
                "team": token_data.get("team") or {},
                "authed_user": token_data.get("authed_user") or {},
            }
        elif spec.auth_family == "google":
            token_data = await GoogleWorkplaceClient.exchange_code(
                client_id=settings.GOOGLE_CLIENT_ID,
                client_secret=settings.GOOGLE_CLIENT_SECRET,
                code=code,
                redirect_uri=redirect_uri,
            )
            access_token = token_data.get("access_token")
            if not access_token:
                raise ValueError("Google OAuth response missing access token")
            scopes = str(token_data.get("scope") or "").split()
            credentials_dict = _with_expires_at({
                "access_token": access_token,
                "refresh_token": token_data.get("refresh_token"),
                "expires_in": token_data.get("expires_in"),
                "scope": token_data.get("scope"),
            })
        elif spec.auth_family == "microsoft":
            token_data = await MicrosoftWorkplaceClient.exchange_code(
                client_id=settings.MICROSOFT_CLIENT_ID,
                client_secret=settings.MICROSOFT_CLIENT_SECRET,
                code=code,
                redirect_uri=redirect_uri,
                tenant=settings.MICROSOFT_TENANT_ID or "common",
            )
            access_token = token_data.get("access_token")
            if not access_token:
                raise ValueError("Microsoft OAuth response missing access token")
            scopes = str(token_data.get("scope") or "").split()
            credentials_dict = _with_expires_at({
                "access_token": access_token,
                "refresh_token": token_data.get("refresh_token"),
                "expires_in": token_data.get("expires_in"),
                "scope": token_data.get("scope"),
            })
        else:
            raise ValueError(f"Unsupported provider: {provider}")

        stored = await self.data.upsert_connection(
            organization_id=org_id,
            connected_by_id=user_id,
            provider=provider,
            scopes=[s for s in scopes if s],
            credentials_dict=credentials_dict,
        )
        return {
            "connection": stored,
            "provider": provider,
            "organization_id": org_id,
            "user_id": user_id,
        }

    async def handle_slack_oauth_callback(self, *, state: str, code: str) -> Dict[str, Any]:
        return await self.handle_oauth_callback(provider="slack", state=state, code=code)

    async def disconnect(self, *, organization_id: UUID, provider: str) -> bool:
        return await self.data.disconnect_connection(organization_id=organization_id, provider=provider)

    async def update_connection_config(
        self,
        *,
        organization_id: UUID,
        connection_id: UUID,
        allowlisted_channels: Optional[List[str]] = None,
        allowlisted_labels: Optional[List[str]] = None,
        allowlisted_mail_folders: Optional[List[str]] = None,
        allowlisted_team_channels: Optional[List[str]] = None,
        sync_frequency_minutes: Optional[int] = None,
    ):
        current = await self.data.get_connection_by_id(connection_id, organization_id)
        if not current:
            return None
        cfg = dict(current.config_json or {})
        if allowlisted_channels is not None:
            cfg["allowlisted_channels"] = allowlisted_channels
        if allowlisted_labels is not None:
            cfg["allowlisted_labels"] = allowlisted_labels
        if allowlisted_mail_folders is not None:
            cfg["allowlisted_mail_folders"] = allowlisted_mail_folders
        if allowlisted_team_channels is not None:
            cfg["allowlisted_team_channels"] = allowlisted_team_channels
        if sync_frequency_minutes is not None:
            cfg["sync_frequency_minutes"] = int(sync_frequency_minutes)
        return await self.data.update_connection_config(
            connection_id=connection_id,
            organization_id=organization_id,
            config_json=cfg,
        )

    async def create_sync_job(
        self,
        *,
        organization_id: UUID,
        connection_id: UUID,
        initiated_by_id: UUID,
        mode: str,
        days: int,
    ):
        now = datetime.now(timezone.utc)
        window_start = now - timedelta(days=max(1, min(days, 365)))
        job = await self.data.create_ingestion_job(
            organization_id=organization_id,
            connection_id=connection_id,
            initiated_by_id=initiated_by_id,
            mode=mode,
            window_start=window_start,
            window_end=now,
        )
        if workplace_ingestion_sqs_enabled():
            try:
                enqueue_workplace_ingestion_job(
                    job_id=job.id,
                    organization_id=organization_id,
                    connection_id=connection_id,
                    mode=mode,
                    days=days,
                    window_start=window_start,
                    window_end=now,
                )
            except Exception as exc:
                await self.data.set_ingestion_job_state(
                    job_id=job.id,
                    status="failed",
                    error_detail=f"SQS enqueue failed: {exc}"[:8000],
                )
                raise
        return job

    async def run_sync_job(
        self,
        *,
        job_id: UUID,
        organization_id: UUID,
        sqs_receive_count: int = 1,
    ) -> None:
        job = await self.data.get_ingestion_job(job_id=job_id, organization_id=organization_id)
        if not job:
            return
        await self.data.sync_ingestion_sqs_attempt(job_id=job.id, sqs_receive_count=sqs_receive_count)
        await self.data.set_ingestion_job_state(job_id=job.id, status="processing")
        conn = await self.data.get_connection_by_id(job.connection_id, organization_id)
        if not conn:
            await self.data.set_ingestion_job_state(
                job_id=job.id,
                status="failed",
                error_detail="Workplace connection not found",
            )
            return

        creds = await self.data.get_decrypted_credentials(
            organization_id=organization_id,
            provider=conn.provider,
        )
        if creds and conn.provider in ("gmail", "google_workspace", "outlook", "teams"):
            creds = await ensure_fresh_credentials(
                self.data,
                organization_id=organization_id,
                provider=conn.provider,
                creds=creds,
            )
        if not creds:
            await self.data.set_ingestion_job_state(
                job_id=job.id,
                status="failed",
                error_detail=f"Missing credentials for {conn.provider}",
            )
            return

        created = 0
        updated = 0
        try:
            if conn.provider == "slack":
                created, updated = await sync_slack_connection(
                    data=self.data,
                    organization_id=organization_id,
                    conn=conn,
                    job=job,
                    creds=creds,
                )
            elif conn.provider in ("gmail", "google_workspace"):
                created, updated = await sync_google_mail_connection(
                    data=self.data,
                    organization_id=organization_id,
                    conn=conn,
                    job=job,
                    creds=creds,
                    provider=conn.provider,
                )
            elif conn.provider == "outlook":
                created, updated = await sync_outlook_connection(
                    data=self.data,
                    organization_id=organization_id,
                    conn=conn,
                    job=job,
                    creds=creds,
                )
            elif conn.provider == "teams":
                created, updated = await sync_teams_connection(
                    data=self.data,
                    organization_id=organization_id,
                    conn=conn,
                    job=job,
                    creds=creds,
                )
            else:
                await self.data.set_ingestion_job_state(
                    job_id=job.id,
                    status="failed",
                    error_detail=f"Provider not implemented: {conn.provider}",
                )
                return

            intelligence_enqueued = False
            if intelligence_sqs_enabled() and (created > 0 or updated > 0):
                intel_data = WorkplaceIntelligenceData()
                thread_id = str(job.id)
                run = await intel_data.create_run(
                    organization_id=organization_id,
                    ingestion_job_id=job.id,
                    time_window_start=job.window_start,
                    time_window_end=job.window_end,
                    langgraph_thread_id=thread_id,
                )
                try:
                    enqueue_intelligence_job(
                        run_id=run.id,
                        organization_id=organization_id,
                        ingestion_job_id=job.id,
                        time_window_start=job.window_start,
                        time_window_end=job.window_end,
                    )
                    await intel_data.update_run(
                        run_id=run.id,
                        organization_id=organization_id,
                        status="pending",
                    )
                    intelligence_enqueued = True
                except Exception as intel_exc:
                    logger.exception("Failed to enqueue intelligence job for ingestion_job=%s", job.id)
                    await intel_data.update_run(
                        run_id=run.id,
                        organization_id=organization_id,
                        status="failed",
                        error_log=f"SQS enqueue failed: {intel_exc}",
                    )

            await self.data.set_ingestion_job_state(
                job_id=job.id,
                status="succeeded",
                events_created=created,
                events_updated=updated,
                intelligence_job_enqueued=intelligence_enqueued,
            )
        except Exception as exc:
            retries = max(int(job.retries_count or 0), sqs_receive_count)
            await self.data.set_connection_sync_state(
                connection_id=conn.id,
                organization_id=organization_id,
                last_error=str(exc)[:2000],
                cursor_json=dict(conn.cursor_json or {}),
            )
            await self.data.set_ingestion_job_state(
                job_id=job.id,
                status="failed",
                events_created=created,
                events_updated=updated,
                retries_count=retries,
                error_detail=str(exc)[:8000],
            )
            logger.exception("Workplace sync failed for job_id=%s provider=%s", job.id, conn.provider)

    async def discover_allowlist_targets(
        self, *, organization_id: UUID, connection_id: UUID
    ) -> tuple[str, List[WorkplaceDiscoveryItem]]:
        conn = await self.data.get_connection_by_id(connection_id, organization_id)
        if not conn or conn.status != "connected":
            raise ValueError("Connection not found or not connected")

        creds = await self.data.get_decrypted_credentials(
            organization_id=organization_id,
            provider=conn.provider,
        )
        if not creds:
            raise ValueError("Missing credentials")
        if conn.provider in ("gmail", "google_workspace", "outlook", "teams"):
            creds = await ensure_fresh_credentials(
                self.data,
                organization_id=organization_id,
                provider=conn.provider,
                creds=creds,
            )

        items: List[WorkplaceDiscoveryItem] = []
        token = creds.get("access_token")
        if not token:
            raise ValueError("Missing access token")

        if conn.provider == "slack":
            client = SlackClient(str(token))
            cursor = None
            while True:
                page = await client.list_channels(cursor=cursor, limit=200)
                for ch in page.get("channels") or []:
                    if ch.get("is_archived"):
                        continue
                    cid = str(ch.get("id") or "")
                    name = str(ch.get("name") or cid)
                    items.append(WorkplaceDiscoveryItem(id=cid, name=name, meta=ch.get("is_private") and "private" or "public"))
                cursor = (page.get("response_metadata") or {}).get("next_cursor")
                if not cursor:
                    break
        elif conn.provider in ("gmail", "google_workspace"):
            client = GoogleWorkplaceClient(str(token))
            for lb in await client.list_labels():
                lid = str(lb.get("id") or "")
                items.append(
                    WorkplaceDiscoveryItem(
                        id=lid,
                        name=str(lb.get("name") or lid),
                        meta=str(lb.get("type") or ""),
                    )
                )
        elif conn.provider == "outlook":
            client = MicrosoftWorkplaceClient(str(token))
            for folder in await client.list_mail_folders():
                fid = str(folder.get("id") or "")
                items.append(
                    WorkplaceDiscoveryItem(
                        id=fid,
                        name=str(folder.get("displayName") or fid),
                    )
                )
        elif conn.provider == "teams":
            client = MicrosoftWorkplaceClient(str(token))
            for team in await client.list_teams():
                team_id = str(team.get("id") or "")
                team_name = str(team.get("displayName") or team_id)
                for ch in await client.list_team_channels(team_id):
                    ch_id = str(ch.get("id") or "")
                    items.append(
                        WorkplaceDiscoveryItem(
                            id=f"{team_id}:{ch_id}",
                            name=f"{team_name} / {ch.get('displayName') or ch_id}",
                        )
                    )
        else:
            raise ValueError(f"Discovery not supported for {conn.provider}")

        return conn.provider, items
