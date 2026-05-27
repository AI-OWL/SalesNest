"""Post-OAuth bootstrap: default allowlists and initial ingestion sync."""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.features.workplace.persistence.data import WorkplaceData
from app.features.workplace.sqs.ingestion_sqs import workplace_ingestion_sqs_enabled
logger = logging.getLogger(__name__)


def _connection_has_allowlist(provider: str, cfg: Dict[str, Any]) -> bool:
    if provider == "slack":
        return bool(cfg.get("allowlisted_channels"))
    if provider in ("gmail", "google_workspace"):
        return bool(cfg.get("allowlisted_labels"))
    if provider == "outlook":
        return bool(cfg.get("allowlisted_mail_folders"))
    if provider == "teams":
        return bool(cfg.get("allowlisted_team_channels"))
    return False


def _default_allowlist_patch(provider: str, cfg: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(cfg)
    if provider in ("gmail", "google_workspace") and not out.get("allowlisted_labels"):
        out["allowlisted_labels"] = ["INBOX"]
    elif provider == "outlook" and not out.get("allowlisted_mail_folders"):
        out["allowlisted_mail_folders"] = ["inbox"]
    return out


async def apply_default_allowlist_if_needed(
    data: WorkplaceData,
    *,
    organization_id: UUID,
    connection_id: UUID,
    provider: str,
) -> Dict[str, Any]:
    conn = await data.get_connection_by_id(connection_id, organization_id)
    if not conn:
        return {}
    cfg = _default_allowlist_patch(provider, dict(conn.config_json or {}))
    if cfg == dict(conn.config_json or {}):
        return cfg
    await data.update_connection_config(
        connection_id=connection_id,
        organization_id=organization_id,
        config_json=cfg,
    )
    logger.info("workplace_default_allowlist org=%s provider=%s", organization_id, provider)
    return cfg


async def bootstrap_post_connect_sync(
    engine: Any,
    *,
    organization_id: UUID,
    connection_id: UUID,
    user_id: UUID,
    provider: str,
) -> Optional[UUID]:
    """
    After admin connects a workspace: set mail defaults, then enqueue/run first sync.
    Returns ingestion job id when sync started.
    """
    cfg = await apply_default_allowlist_if_needed(
        engine.data,
        organization_id=organization_id,
        connection_id=connection_id,
        provider=provider,
    )
    if not _connection_has_allowlist(provider, cfg):
        logger.info(
            "workplace_post_connect_skip_sync org=%s provider=%s (allowlist required)",
            organization_id,
            provider,
        )
        return None

    job = await engine.create_sync_job(
        organization_id=organization_id,
        connection_id=connection_id,
        initiated_by_id=user_id,
        mode="post_connect",
        days=30,
    )
    if not workplace_ingestion_sqs_enabled():
        await engine.run_sync_job(job_id=job.id, organization_id=organization_id)
    return job.id
