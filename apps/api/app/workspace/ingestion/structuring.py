"""Map raw ingest events into clean structured payloads for the analysis queue."""

from __future__ import annotations

from typing import Any, Dict

from app.workspace.contracts import IngestEventV1, StructuredIngestPayloadV1

_PROVIDER_APP_LABELS: Dict[str, str] = {
    "google_drive": "Google Drive",
    "google_gmail": "Gmail",
    "google_calendar": "Google Calendar",
    "google_chat": "Google Chat",
    "slack": "Slack",
    "outlook": "Outlook",
    "microsoft_teams": "Microsoft Teams",
    "hubspot": "HubSpot",
    "salesforce": "Salesforce",
    "followupboss": "Follow Up Boss",
}


def structure_ingest_event(event: IngestEventV1) -> StructuredIngestPayloadV1:
    payload = event.payload or {}
    title = _extract_title(event, payload)
    content = _extract_content(event, payload)
    actor = _extract_actor(event, payload)
    return StructuredIngestPayloadV1(
        provider=event.provider,
        external_id=event.external_id,
        event_type=event.event_type,
        source_app=_PROVIDER_APP_LABELS.get(event.provider, event.provider),
        occurred_at=event.occurred_at,
        actor=actor.get("display_name") or actor.get("email") or event.actor_email,
        title=title,
        summary=(event.snippet or "")[:500] or None,
        content={**content, "actor": actor},
        metadata={
            "provider": event.provider,
            "event_type": event.event_type,
            "channel_id": payload.get("channel_id") or payload.get("space"),
            "thread_id": payload.get("thread_ts") or payload.get("thread"),
        },
    )


def attach_structured_payload(event: IngestEventV1) -> IngestEventV1:
    structured = structure_ingest_event(event)
    merged = dict(event.payload or {})
    merged["structured"] = structured.model_dump(mode="json")
    return event.model_copy(update={"payload": merged})


def _extract_actor(event: IngestEventV1, payload: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "external_id": payload.get("actor_external_id") or event.actor_email,
        "display_name": payload.get("actor_display_name"),
        "email": payload.get("actor_email") or event.actor_email,
        "profile_id": payload.get("actor_profile_id"),
    }


def _extract_title(event: IngestEventV1, payload: Dict[str, Any]) -> str | None:
    for key in ("subject", "space_display_name", "channel_name", "team_name", "company", "stage"):
        val = payload.get(key)
        if val:
            return str(val)[:256]
    if event.event_type.startswith("drive."):
        return event.snippet
    return None


def _extract_content(event: IngestEventV1, payload: Dict[str, Any]) -> Dict[str, Any]:
    base: Dict[str, Any] = {"snippet": event.snippet}
    for key in (
        "thread_id",
        "thread_ts",
        "subject",
        "label_ids",
        "mime_type",
        "web_view_link",
        "html_link",
        "web_link",
        "channel_id",
        "channel_name",
        "space",
        "space_display_name",
        "team_id",
        "team_name",
        "chat_id",
        "attendees",
        "status",
        "record_type",
        "stage",
        "amount",
        "close_date",
        "lost_reason",
        "company",
        "job_title",
        "lifecycle_stage",
        "phone",
        "message_id",
    ):
        if key in payload:
            base[key] = payload[key]
    return base
