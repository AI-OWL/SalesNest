"""Company DNA auto-sync — in-process scheduler, same pattern as work_board/scheduler.py.

Checks linked tools that have auto-sync on. CRM deals are fingerprinted and Company DNA is
re-enriched only when they changed. Workspace tools reuse the ingestion heartbeat.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import re
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, Optional
from uuid import UUID

from app.core.config import settings

logger = logging.getLogger(__name__)

_started = False
_LOCK_KEY = 0x444E4153594E  # "DNASYN"
_TICK_SECONDS = 300
DEAL_PROVIDERS = ("hubspot", "salesforce")
# ponytail: each re-enrichment is an LLM call and appends objections, so cap it at one per hour.
_MIN_ENRICH_GAP = timedelta(hours=1)
_PENDING_TIMEOUT = timedelta(minutes=30)


def start_dna_sync_scheduler() -> None:
    global _started
    if _started or not settings.DNA_SYNC_SCHEDULER_ENABLED:
        return
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return
    _started = True
    threading.Thread(target=_loop, name="dna-sync-scheduler", daemon=True).start()


def check_interval(frequency: Optional[str]) -> timedelta:
    """Parse the stored label, e.g. "Every 15 minutes" or "Every 3 hours"."""
    m = re.search(r"(\d+)\s*(minute|hour)", frequency or "", re.I)
    if not m:
        return timedelta(hours=1)
    n = int(m.group(1))
    delta = timedelta(minutes=n) if m.group(2).lower() == "minute" else timedelta(hours=n)
    return max(delta, timedelta(minutes=15))


def _age(iso: Optional[str], now: datetime) -> timedelta:
    try:
        at = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return timedelta.max
    return now - (at if at.tzinfo else at.replace(tzinfo=timezone.utc))


def is_due(mapping: Dict[str, Any], now: datetime) -> bool:
    return bool(mapping.get("auto_sync_enabled")) and _age(
        mapping.get("auto_sync_checked_at"), now
    ) >= check_interval(mapping.get("sync_frequency"))


def deals_fingerprint(deals: Iterable[Any]) -> str:
    """Order-independent hash of the deal fields that matter to Company DNA."""
    rows = sorted(
        json.dumps(
            [d.deal_id, d.name, d.stage, d.outcome, d.amount, d.close_date, d.lost_reason],
            default=str,
        )
        for d in deals
    )
    return hashlib.sha256("\n".join(rows).encode()).hexdigest()


def should_enrich(mapping: Dict[str, Any], fingerprint: str, now: datetime) -> bool:
    return (
        mapping.get("auto_sync_fingerprint") != fingerprint
        and _age(mapping.get("auto_sync_applied_at"), now) >= _MIN_ENRICH_GAP
    )


def _patch_mapping(org_id: UUID, provider: str, patch: Dict[str, Any]) -> None:
    from app.core.database import get_db_session
    from app.models import CRMConnection

    with get_db_session() as db:
        row = (
            db.query(CRMConnection)
            .filter(CRMConnection.organization_id == org_id, CRMConnection.provider == provider)
            .with_for_update()
            .first()
        )
        if row:
            row.field_mapping = {**(row.field_mapping or {}), **patch}


async def _refresh_and_record(
    org_id: UUID, provider: str, days: int, deals: Optional[int] = None
) -> bool:
    """Run the DNA refresh and mirror its real outcome onto the CRM connection."""
    from app.features.crm.data import CRMData
    from app.features.hatch_ai.deep_enrichment import get_crm_enrichment_status_for_admin

    from .crm_refresh import (
        get_dna_crm_refresh_settings,
        merge_dna_crm_refresh_settings,
        run_refresh_dna_from_crm_job,
    )

    await run_refresh_dna_from_crm_job(org_id, days)
    result = get_crm_enrichment_status_for_admin(org_id)
    ok = (
        result.get("status") == "complete"
        and get_dna_crm_refresh_settings(org_id).get("status") != "failed"
    )
    error = None if ok else "CRM sync failed. Check the connection and try again."
    if not ok:
        merge_dna_crm_refresh_settings(
            org_id, {"status": "failed", "error": result.get("error") or error}
        )
    await CRMData().update_deal_sync_metadata(
        org_id,
        provider,
        status="connected",
        sync_status="success" if ok else "failed",
        deals_count=(deals or int(result.get("deals_analyzed") or 0)) if ok else None,
        objections_count=int(result.get("objections_found") or 0) if ok else None,
        error=error,
    )
    return ok


async def run_manual_sync(org_id: UUID, days: int) -> None:
    from app.features.crm.deal_enrichment import _pick_oauth_crm_connection

    from .crm_refresh import run_refresh_dna_from_crm_job

    provider = _pick_oauth_crm_connection(org_id)
    if not provider:
        await run_refresh_dna_from_crm_job(org_id, days)
    elif await _refresh_and_record(org_id, provider, days):
        # Hold off auto-sync so it doesn't immediately repeat this refresh.
        _patch_mapping(
            org_id, provider, {"auto_sync_applied_at": datetime.now(timezone.utc).isoformat()}
        )


async def sync_crm_if_changed(
    org_id: UUID, provider: str, mapping: Dict[str, Any], now: datetime
) -> bool:
    from app.features.crm.deal_enrichment import pull_deals_for_org

    from .crm_refresh import get_dna_crm_refresh_settings, merge_dna_crm_refresh_settings

    refresh = get_dna_crm_refresh_settings(org_id)
    if (
        refresh.get("status") == "pending"
        and _age(refresh.get("updated_at"), now) < _PENDING_TIMEOUT
    ):
        return False

    ts = now.isoformat()
    _patch_mapping(org_id, provider, {"auto_sync_checked_at": ts})
    days = max(30, min(180, int(mapping.get("sync_timeline_days") or 90)))
    deals = await pull_deals_for_org(org_id, timeline_days=days, enrich=False)
    if not deals:  # the puller also returns [] on provider errors
        return False
    fingerprint = deals_fingerprint(deals)
    if not should_enrich(mapping, fingerprint, now):
        return False

    merge_dna_crm_refresh_settings(
        org_id,
        {
            "status": "pending",
            "timeline_days": days,
            "started_at": ts,
            "updated_at": ts,
            "error": None,
        },
    )
    ok = await _refresh_and_record(org_id, provider, days, len(deals))
    _patch_mapping(
        org_id,
        provider,
        {"auto_sync_applied_at": ts, **({"auto_sync_fingerprint": fingerprint} if ok else {})},
    )
    return ok


async def run_once(now: datetime) -> None:
    from sqlalchemy import text

    from app.core.database import get_db_session
    from app.features.crm.deal_enrichment import _pick_oauth_crm_connection
    from app.models import CRMConnection

    with get_db_session() as db:
        # ponytail: scans all connected CRMs; index the flag if this grows past a few thousand.
        due = [
            (c.organization_id, c.provider, dict(c.field_mapping))
            for c in db.query(CRMConnection).filter(
                CRMConnection.status == "connected", CRMConnection.provider.in_(DEAL_PROVIDERS)
            )
            if isinstance(c.field_mapping, dict) and is_due(c.field_mapping, now)
        ]
        has_workspace = bool(
            db.execute(text("SELECT to_regclass('workspace_connections')")).scalar()
        )

    for org_id, provider, mapping in due:
        try:
            # Enrichment reads one CRM per org, so only that one can drive auto-sync.
            if _pick_oauth_crm_connection(org_id) == provider:
                await sync_crm_if_changed(org_id, provider, mapping, now)
        except Exception:
            logger.exception("dna auto-sync failed org=%s provider=%s", org_id, provider)

    if has_workspace:
        from app.features.workspace.ingestion_service import WorkspaceIngestionService

        await WorkspaceIngestionService().heartbeat_once()


def _loop() -> None:
    from sqlalchemy import text

    from app.core.database import engine

    time.sleep(60)
    while True:
        try:
            with engine.connect() as conn, conn.begin():
                if conn.execute(
                    text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": _LOCK_KEY}
                ).scalar():
                    asyncio.run(run_once(datetime.now(timezone.utc)))
        except Exception:
            logger.exception("dna sync scheduler run failed")
        time.sleep(_TICK_SECONDS)
