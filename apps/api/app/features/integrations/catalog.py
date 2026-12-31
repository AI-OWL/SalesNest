"""Catalog aliases between the unified provider ids and existing engines."""

from __future__ import annotations

from typing import Optional

# Unified catalog id → existing CRM engine id
CRM_ENGINE_IDS = {
    "hubspot": "hubspot",
    "salesforce": "salesforce",
    "followupboss": "followupboss",
}

# Unified catalog id → existing workspace engine id
WORKSPACE_ENGINE_IDS = {
    "google_drive": "google_drive",
    "gmail": "google_gmail",
    "google_calendar": "google_calendar",
    "google_meet": "google_calendar",
    "google_chat": "google_chat",
    "slack": "slack",
    "outlook_mail": "outlook",
    "outlook_calendar": "outlook",
    "microsoft_teams": "microsoft_teams",
    "microsoft_teams_meetings": "microsoft_teams",
    "hubspot": "hubspot",
    "salesforce": "salesforce",
    "followupboss": "followupboss",
}

BUILTIN_IDS = {"salesnest_mcp", "custom_webhooks", "data_export_api", "scorm_export"}

# Reverse: engine provider → catalog ids that should inherit its live status
ENGINE_TO_CATALOG: dict[str, list[str]] = {}
for catalog_id, engine_id in {**WORKSPACE_ENGINE_IDS, **CRM_ENGINE_IDS}.items():
    ENGINE_TO_CATALOG.setdefault(engine_id, [])
    if catalog_id not in ENGINE_TO_CATALOG[engine_id]:
        ENGINE_TO_CATALOG[engine_id].append(catalog_id)


def crm_engine_id(provider: str) -> Optional[str]:
    return CRM_ENGINE_IDS.get(provider)


def workspace_engine_id(provider: str) -> Optional[str]:
    return WORKSPACE_ENGINE_IDS.get(provider)


def is_live_provider(provider: str) -> bool:
    return provider in CRM_ENGINE_IDS or provider in WORKSPACE_ENGINE_IDS or provider in BUILTIN_IDS
