"""Provider-specific sync implementations for workplace ingestion."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from workplace_data.connectors import GoogleWorkplaceClient, MicrosoftWorkplaceClient, SlackClient
from workplace_data.redaction import redact_text

from app.features.workplace.persistence.data import WorkplaceData

logger = logging.getLogger(__name__)

SyncCounts = Tuple[int, int]  # created, updated


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _effective_since(
    *,
    job: Any,
    cursor: Dict[str, Any],
    cursor_key: str,
) -> Optional[datetime]:
    """Lower bound for fetching new events."""
    window_start = _as_utc(getattr(job, "window_start", None))
    cursor_ts = cursor.get(cursor_key)
    cursor_dt = None
    if cursor_ts is not None:
        if cursor_key.endswith("_ms"):
            cursor_dt = datetime.fromtimestamp(int(cursor_ts) / 1000.0, tz=timezone.utc)
        elif isinstance(cursor_ts, (int, float)):
            cursor_dt = datetime.fromtimestamp(float(cursor_ts), tz=timezone.utc)
        else:
            try:
                cursor_dt = _as_utc(datetime.fromisoformat(str(cursor_ts).replace("Z", "+00:00")))
            except ValueError:
                cursor_dt = None
    if window_start and cursor_dt:
        return max(window_start, cursor_dt)
    return window_start or cursor_dt


def _within_window(occurred_at: datetime, job: Any) -> bool:
    occurred = _as_utc(occurred_at) or occurred_at
    start = _as_utc(getattr(job, "window_start", None))
    end = _as_utc(getattr(job, "window_end", None))
    if start and occurred < start:
        return False
    if end and occurred > end:
        return False
    return True


async def sync_slack_connection(
    *,
    data: WorkplaceData,
    organization_id: UUID,
    conn: Any,
    job: Any,
    creds: Dict[str, Any],
) -> SyncCounts:
    token = creds.get("access_token")
    if not token:
        raise ValueError("Missing Slack access token")

    client = SlackClient(token)
    cfg = conn.config_json or {}
    allowlisted = list(cfg.get("allowlisted_channels") or [])
    if not allowlisted:
        raise ValueError("No allowlisted_channels configured")

    created = 0
    updated = 0
    cursor_json = dict(conn.cursor_json or {})
    user_cache: Dict[str, Dict[str, Any]] = {}
    window_start = _as_utc(getattr(job, "window_start", None))

    for channel in allowlisted:
        ch_cursor = (cursor_json.get(channel) or {}).get("latest_ts")
        oldest = None
        if job.mode != "backfill" and ch_cursor:
            oldest = str(ch_cursor)
        elif window_start:
            oldest = str(window_start.timestamp())

        next_cursor = None
        latest_ts = ch_cursor
        while True:
            page = await client.list_channel_messages(
                channel_id=channel,
                oldest_ts=oldest,
                cursor=next_cursor,
                limit=200,
            )
            messages = page.get("messages") or []
            for msg in messages:
                user_id = msg.get("user")
                user_email = None
                user_name = None
                if user_id:
                    if user_id not in user_cache:
                        try:
                            user_data = await client.resolve_user(str(user_id))
                            user_cache[user_id] = user_data.get("user") or {}
                        except Exception:
                            user_cache[user_id] = {}
                    usr = user_cache[user_id]
                    profile = usr.get("profile") or {}
                    user_email = profile.get("email")
                    user_name = usr.get("real_name") or usr.get("name")

                ts = str(msg.get("ts") or "")
                link = await client.permalink(channel_id=channel, message_ts=ts) if ts else None
                normalized = client.normalize_event(
                    provider_message=msg,
                    channel_id=channel,
                    channel_name=channel,
                    user_email=user_email,
                    user_display_name=user_name,
                    permalink=link,
                )
                if not _within_window(normalized["occurred_at"], job):
                    continue
                normalized["body_redacted"] = redact_text(normalized.get("body_text") or "")
                normalized["body_text"] = None  # do not persist raw PII in DB
                _, is_create = await data.upsert_event(
                    organization_id=organization_id,
                    connection_id=conn.id,
                    event=normalized,
                )
                if is_create:
                    created += 1
                else:
                    updated += 1
                if ts and (latest_ts is None or float(ts) > float(latest_ts)):
                    latest_ts = ts

            md = page.get("response_metadata") or {}
            next_cursor = md.get("next_cursor")
            if not next_cursor:
                break

        cursor_json[channel] = {"latest_ts": latest_ts}

    await data.set_connection_sync_state(
        connection_id=conn.id,
        organization_id=organization_id,
        last_sync_at=datetime.now(timezone.utc),
        last_error=None,
        cursor_json=cursor_json,
    )
    return created, updated


async def sync_google_mail_connection(
    *,
    data: WorkplaceData,
    organization_id: UUID,
    conn: Any,
    job: Any,
    creds: Dict[str, Any],
    provider: str,
) -> SyncCounts:
    token = creds.get("access_token")
    if not token:
        raise ValueError("Missing Google access token")

    client = GoogleWorkplaceClient(token)
    cfg = conn.config_json or {}
    allowlisted = list(cfg.get("allowlisted_labels") or [])
    if not allowlisted:
        raise ValueError("No allowlisted_labels configured")

    labels = await client.list_labels()
    label_names = {str(lb.get("id")): str(lb.get("name") or lb.get("id")) for lb in labels}

    created = 0
    updated = 0
    cursor_json = dict(conn.cursor_json or {})

    for label_id in allowlisted:
        label_name = label_names.get(label_id, label_id)
        label_cursor = cursor_json.get(label_id) or {}
        since = _effective_since(job=job, cursor=label_cursor, cursor_key="latest_internal_ms")
        gmail_query = None
        if since:
            gmail_query = f"after:{int(since.timestamp())}"

        page_token = None
        latest_internal_ms = label_cursor.get("latest_internal_ms")

        while True:
            listing = await client.list_messages(
                label_id=label_id,
                page_token=page_token,
                max_results=50,
                query=gmail_query,
            )
            stubs = listing.get("messages") or []
            if not stubs:
                break

            for stub in stubs:
                msg_id = str(stub.get("id"))
                full = await client.get_message(msg_id)
                normalized = client.normalize_message(
                    provider=provider,
                    label_id=label_id,
                    label_name=label_name,
                    msg=stub,
                    full=full,
                )
                if not _within_window(normalized["occurred_at"], job):
                    continue
                internal_ms = int(full.get("internalDate") or 0)
                if internal_ms and (
                    latest_internal_ms is None or internal_ms > int(latest_internal_ms)
                ):
                    latest_internal_ms = internal_ms

                normalized["body_redacted"] = redact_text(normalized.get("body_text") or "")
                normalized["body_text"] = None
                _, is_create = await data.upsert_event(
                    organization_id=organization_id,
                    connection_id=conn.id,
                    event=normalized,
                )
                if is_create:
                    created += 1
                else:
                    updated += 1

            page_token = listing.get("nextPageToken")
            if not page_token:
                break
            if job.mode != "backfill" and gmail_query:
                break

        cursor_json[label_id] = {"latest_internal_ms": latest_internal_ms}

    await data.set_connection_sync_state(
        connection_id=conn.id,
        organization_id=organization_id,
        last_sync_at=datetime.now(timezone.utc),
        last_error=None,
        cursor_json=cursor_json,
    )
    return created, updated


async def sync_outlook_connection(
    *,
    data: WorkplaceData,
    organization_id: UUID,
    conn: Any,
    job: Any,
    creds: Dict[str, Any],
) -> SyncCounts:
    token = creds.get("access_token")
    if not token:
        raise ValueError("Missing Microsoft access token")

    client = MicrosoftWorkplaceClient(token)
    cfg = conn.config_json or {}
    folders = list(cfg.get("allowlisted_mail_folders") or [])
    if not folders:
        raise ValueError("No allowlisted_mail_folders configured")

    all_folders = await client.list_mail_folders()
    folder_names = {str(f.get("id")): str(f.get("displayName") or f.get("id")) for f in all_folders}

    created = 0
    updated = 0
    cursor_json = dict(conn.cursor_json or {})

    for folder_id in folders:
        folder_name = folder_names.get(folder_id, folder_id)
        folder_cursor = cursor_json.get(folder_id) or {}
        received_after = _effective_since(
            job=job, cursor=folder_cursor, cursor_key="latest_received_at"
        )
        if received_after is None:
            received_after = _as_utc(getattr(job, "window_start", None))

        next_link = None
        latest_received = folder_cursor.get("latest_received_at")

        while True:
            page = await client.list_mail_messages(
                folder_id=folder_id,
                top=50,
                skip_token=next_link,
                received_after=received_after if not next_link else None,
            )
            for msg in page.get("value") or []:
                normalized = client.normalize_outlook_message(
                    msg, folder_id=folder_id, folder_name=folder_name
                )
                if not _within_window(normalized["occurred_at"], job):
                    continue
                occurred_iso = normalized["occurred_at"].isoformat()
                if not latest_received or occurred_iso > str(latest_received):
                    latest_received = occurred_iso

                normalized["body_redacted"] = redact_text(normalized.get("body_text") or "")
                normalized["body_text"] = None
                _, is_create = await data.upsert_event(
                    organization_id=organization_id,
                    connection_id=conn.id,
                    event=normalized,
                )
                if is_create:
                    created += 1
                else:
                    updated += 1

            next_link = page.get("@odata.nextLink")
            if not next_link:
                break
            if job.mode != "backfill":
                break

        cursor_json[folder_id] = {"latest_received_at": latest_received}

    await data.set_connection_sync_state(
        connection_id=conn.id,
        organization_id=organization_id,
        last_sync_at=datetime.now(timezone.utc),
        last_error=None,
        cursor_json=cursor_json,
    )
    return created, updated


async def sync_teams_connection(
    *,
    data: WorkplaceData,
    organization_id: UUID,
    conn: Any,
    job: Any,
    creds: Dict[str, Any],
) -> SyncCounts:
    token = creds.get("access_token")
    if not token:
        raise ValueError("Missing Microsoft access token")

    client = MicrosoftWorkplaceClient(token)
    cfg = conn.config_json or {}
    channels = list(cfg.get("allowlisted_team_channels") or [])
    if not channels:
        raise ValueError("No allowlisted_team_channels configured (teamId:channelId)")

    created = 0
    updated = 0
    cursor_json = dict(conn.cursor_json or {})

    for entry in channels:
        if ":" not in entry:
            logger.warning("Skipping invalid teams channel entry: %s", entry)
            continue
        team_id, channel_id = entry.split(":", 1)
        channel_name = entry
        ch_cursor = cursor_json.get(entry) or {}
        since = _effective_since(job=job, cursor=ch_cursor, cursor_key="latest_created_at")

        next_link = None
        latest_created = ch_cursor.get("latest_created_at")

        while True:
            page = await client.list_channel_messages(
                team_id=team_id,
                channel_id=channel_id,
                top=50,
                skip_token=next_link,
            )
            for msg in page.get("value") or []:
                normalized = client.normalize_teams_message(
                    msg,
                    team_id=team_id,
                    channel_id=channel_id,
                    channel_name=channel_name,
                )
                if since and _as_utc(normalized["occurred_at"]) and _as_utc(normalized["occurred_at"]) < since:
                    continue
                if not _within_window(normalized["occurred_at"], job):
                    continue
                occurred_iso = normalized["occurred_at"].isoformat()
                if not latest_created or occurred_iso > str(latest_created):
                    latest_created = occurred_iso

                normalized["body_redacted"] = redact_text(normalized.get("body_text") or "")
                normalized["body_text"] = None
                _, is_create = await data.upsert_event(
                    organization_id=organization_id,
                    connection_id=conn.id,
                    event=normalized,
                )
                if is_create:
                    created += 1
                else:
                    updated += 1

            next_link = page.get("@odata.nextLink")
            if not next_link:
                break
            if job.mode != "backfill":
                break

        cursor_json[entry] = {"latest_created_at": latest_created}

    await data.set_connection_sync_state(
        connection_id=conn.id,
        organization_id=organization_id,
        last_sync_at=datetime.now(timezone.utc),
        last_error=None,
        cursor_json=cursor_json,
    )
    return created, updated
