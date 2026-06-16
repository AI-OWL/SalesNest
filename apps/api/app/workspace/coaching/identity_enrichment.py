"""Resolve actor identity on ingest events before structuring."""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from app.workspace.coaching.identity_resolver import WorkspaceIdentityResolver
from app.workspace.contracts import ConnectorCredentials, IngestEventV1

_CHAT_PROVIDERS = frozenset({"slack", "google_chat", "microsoft_teams"})


async def resolve_event_identity(
    event: IngestEventV1,
    *,
    organization_id: UUID,
    credentials: Optional[ConnectorCredentials] = None,
) -> IngestEventV1:
    if event.provider not in _CHAT_PROVIDERS:
        return event

    payload = dict(event.payload or {})
    external_id = payload.get("actor_external_id") or event.actor_email
    if not external_id:
        return event

    resolver = WorkspaceIdentityResolver(organization_id)
    identity = await resolver.resolve(
        provider=event.provider,
        external_user_id=str(external_id),
        credentials=credentials,
        hint_email=payload.get("actor_email"),
        hint_name=payload.get("actor_display_name"),
    )

    payload["actor_external_id"] = str(external_id)
    payload["actor_display_name"] = identity.get("display_name") or payload.get(
        "actor_display_name"
    )
    payload["actor_email"] = identity.get("email") or payload.get("actor_email")
    if identity.get("profile_id"):
        payload["actor_profile_id"] = identity["profile_id"]

    actor_email = identity.get("email") or event.actor_email
    return event.model_copy(update={"payload": payload, "actor_email": actor_email})
