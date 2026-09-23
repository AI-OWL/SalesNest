"""Live Postgres / Supabase DB telemetry for infra ops."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.logging_bridge import get_logger
from app.features.platform_ops.schemas.infra_cost import (
    DbClientHit,
    DbKpiOut,
    DbTableStat,
    DbTelemetryOut,
    InfraSourceStatus,
)
from app.features.platform_ops.services.infra_cost import supabase_est
from app.features.platform_ops.settings_bridge import get_settings

logger = get_logger(__name__)

# Process-local memory: IP / app sightings across polls + rate deltas.
_IP_SIGHTINGS: Dict[str, Dict[str, Any]] = {}
_PREV_COUNTERS: Optional[Tuple[float, Dict[str, float]]] = None
_CACHE: Optional[Tuple[float, DbTelemetryOut]] = None
_CACHE_TTL_SEC = 15.0


def _clean_ip(raw: Any) -> str:
    value = str(raw or "local").strip()
    # pg may return CIDR (e.g. 2600:…/128)
    if "/" in value and not value.startswith("/"):
        value = value.split("/", 1)[0]
    return value or "local"

    units = ["B", "KB", "MB", "GB", "TB"]
    value = float(max(n, 0))
    for unit in units:
        if value < 1024 or unit == units[-1]:
            if unit == "B":
                return f"{int(value)} {unit}"
            return f"{value:.2f} {unit}"
        value /= 1024
    return f"{value:.2f} TB"


def _fmt_int(n: float) -> str:
    return f"{int(n):,}"


def _share(part: float, total: float) -> float:
    if total <= 0:
        return 0.0
    return round((part / total) * 100, 1)


def _record_ip_sighting(
    *,
    ip: str,
    user: Optional[str],
    application: Optional[str],
    state: Optional[str],
    query_preview: Optional[str],
) -> None:
    now = datetime.now(timezone.utc).isoformat()
    key = ip or "local"
    entry = _IP_SIGHTINGS.get(key)
    if not entry:
        entry = {
            "client_ip": key,
            "hit_count": 0,
            "users": set(),
            "applications": set(),
            "states": set(),
            "first_seen": now,
            "last_seen": now,
            "last_query": None,
        }
        _IP_SIGHTINGS[key] = entry
    entry["hit_count"] = int(entry["hit_count"]) + 1
    entry["last_seen"] = now
    if user:
        entry["users"].add(user)
    if application:
        entry["applications"].add(application)
    if state:
        entry["states"].add(state)
    if query_preview:
        entry["last_query"] = query_preview[:160]


async def _fetch_database_counters(db: AsyncSession) -> Dict[str, Any]:
    result = await db.execute(
        text(
            """
            SELECT
              current_database() AS datname,
              numbackends::bigint AS backends,
              xact_commit::bigint AS xact_commit,
              xact_rollback::bigint AS xact_rollback,
              blks_read::bigint AS blks_read,
              blks_hit::bigint AS blks_hit,
              tup_returned::bigint AS tup_returned,
              tup_fetched::bigint AS tup_fetched,
              tup_inserted::bigint AS tup_inserted,
              tup_updated::bigint AS tup_updated,
              tup_deleted::bigint AS tup_deleted,
              temp_files::bigint AS temp_files,
              temp_bytes::bigint AS temp_bytes,
              deadlocks::bigint AS deadlocks,
              stats_reset,
              pg_database_size(current_database())::bigint AS size_bytes
            FROM pg_stat_database
            WHERE datname = current_database()
            """
        )
    )
    row = result.mappings().one()
    return dict(row)


async def _fetch_active_clients(db: AsyncSession) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              COALESCE(host(client_addr)::text, 'local') AS client_ip,
              usename::text AS db_user,
              NULLIF(application_name, '') AS application_name,
              state,
              wait_event_type,
              backend_start,
              state_change,
              query_start,
              LEFT(regexp_replace(COALESCE(query, ''), '\\s+', ' ', 'g'), 160) AS query_preview
            FROM pg_stat_activity
            WHERE datname = current_database()
              AND pid <> pg_backend_pid()
              AND backend_type = 'client backend'
            ORDER BY query_start DESC NULLS LAST
            LIMIT 75
            """
        )
    )
    return [dict(r) for r in result.mappings().all()]


async def _fetch_top_tables(db: AsyncSession) -> List[Dict[str, Any]]:
    result = await db.execute(
        text(
            """
            SELECT
              schemaname || '.' || relname AS table_name,
              (seq_scan + idx_scan)::bigint AS reads,
              (n_tup_ins + n_tup_upd + n_tup_del)::bigint AS writes,
              n_tup_ins::bigint AS inserts,
              n_tup_upd::bigint AS updates,
              n_tup_del::bigint AS deletes,
              n_live_tup::bigint AS live_rows,
              pg_total_relation_size(relid)::bigint AS size_bytes
            FROM pg_stat_user_tables
            ORDER BY (seq_scan + idx_scan + n_tup_ins + n_tup_upd + n_tup_del) DESC
            LIMIT 25
            """
        )
    )
    return [dict(r) for r in result.mappings().all()]


def _rate_from_delta(current: Dict[str, float]) -> Dict[str, float]:
    """Per-second rates since last successful poll (process-local)."""
    global _PREV_COUNTERS
    now = time.monotonic()
    if not _PREV_COUNTERS:
        _PREV_COUNTERS = (now, dict(current))
        return {k: 0.0 for k in current}
    prev_t, prev = _PREV_COUNTERS
    elapsed = max(now - prev_t, 0.001)
    rates = {
        key: max(0.0, (float(current.get(key, 0)) - float(prev.get(key, 0))) / elapsed)
        for key in current
    }
    _PREV_COUNTERS = (now, dict(current))
    return rates


async def get_db_telemetry(db: AsyncSession) -> DbTelemetryOut:
    global _CACHE
    now = time.monotonic()
    if _CACHE and (now - _CACHE[0]) < _CACHE_TTL_SEC:
        return _CACHE[1]

    settings = get_settings()
    supabase = await supabase_est.fetch_supabase_cost(db)
    plan_mtd = float(supabase.get("mtd_usd") or 0)
    plan_monthly = float(supabase.get("monthly_usd") or settings.supabase_plan_monthly_usd)

    try:
        counters = await _fetch_database_counters(db)
        clients = await _fetch_active_clients(db)
        tables = await _fetch_top_tables(db)
        status: InfraSourceStatus = "live"
        message = "Live from Postgres pg_stat_* on the SalesNest Supabase database."
    except Exception as exc:
        logger.warning("db_telemetry_failed", error=str(exc))
        out = DbTelemetryOut(
            status="unavailable",
            message=f"Could not read Postgres stats: {exc}",
            kpis=[],
            top_tables=[],
            active_clients=[],
            ip_clients=[],
            generated_at=datetime.now(timezone.utc),
        )
        _CACHE = (now, out)
        return out

    for client in clients:
        client["client_ip"] = _clean_ip(client.get("client_ip"))
        _record_ip_sighting(
            ip=str(client.get("client_ip") or "local"),
            user=client.get("db_user"),
            application=client.get("application_name"),
            state=client.get("state"),
            query_preview=client.get("query_preview"),
        )

    reads = float(counters.get("tup_fetched") or 0) + float(counters.get("tup_returned") or 0)
    writes = (
        float(counters.get("tup_inserted") or 0)
        + float(counters.get("tup_updated") or 0)
        + float(counters.get("tup_deleted") or 0)
    )
    commits = float(counters.get("xact_commit") or 0)
    rollbacks = float(counters.get("xact_rollback") or 0)
    hits = commits + rollbacks
    blks_hit = float(counters.get("blks_hit") or 0)
    blks_read = float(counters.get("blks_read") or 0)
    cache_total = blks_hit + blks_read
    cache_hit_pct = round((blks_hit / cache_total) * 100, 2) if cache_total > 0 else 100.0
    size_bytes = float(counters.get("size_bytes") or 0)
    backends = int(counters.get("backends") or 0)

    # Cost attribution: plan MTD spread across transaction hits since stats reset.
    cost_per_hit = round(plan_mtd / hits, 8) if hits > 0 else 0.0
    cost_per_1k_hits = round(cost_per_hit * 1000, 6)

    rate_keys = {
        "reads": reads,
        "writes": writes,
        "hits": hits,
        "blks_read": blks_read,
    }
    rates = _rate_from_delta(rate_keys)

    stats_reset = counters.get("stats_reset")
    stats_reset_iso = (
        stats_reset.astimezone(timezone.utc).isoformat()
        if isinstance(stats_reset, datetime)
        else None
    )

    kpis = [
        DbKpiOut(
            key="reads",
            label="Tuple reads",
            value=_fmt_int(reads),
            hint=f"~{rates['reads']:.1f}/s since last poll",
            amount=reads,
        ),
        DbKpiOut(
            key="writes",
            label="Tuple writes",
            value=_fmt_int(writes),
            hint=f"ins+upd+del · ~{rates['writes']:.1f}/s",
            amount=writes,
        ),
        DbKpiOut(
            key="hits",
            label="Txn hits",
            value=_fmt_int(hits),
            hint=f"{_fmt_int(commits)} commit · {_fmt_int(rollbacks)} rollback",
            amount=hits,
        ),
        DbKpiOut(
            key="cache_hit",
            label="Cache hit",
            value=f"{cache_hit_pct:.1f}%",
            hint=f"{_fmt_int(blks_hit)} hit · {_fmt_int(blks_read)} disk",
            amount=cache_hit_pct,
        ),
        DbKpiOut(
            key="storage",
            label="DB size",
            value=_fmt_bytes(size_bytes),
            hint="pg_database_size(current)",
            amount=size_bytes,
        ),
        DbKpiOut(
            key="cost_per_hit",
            label="Cost / hit",
            value=f"${cost_per_hit:.6f}",
            hint=f"${cost_per_1k_hits:.4f} / 1K hits · plan MTD ${plan_mtd:,.2f}",
            amount=cost_per_hit,
        ),
        DbKpiOut(
            key="connections",
            label="Backends",
            value=str(backends),
            hint=f"{len(clients)} client sessions visible now",
            amount=float(backends),
        ),
        DbKpiOut(
            key="plan_mtd",
            label="Supabase MTD",
            value=f"${plan_mtd:,.2f}",
            hint=f"Plan ${plan_monthly:,.2f}/mo prorated",
            amount=plan_mtd,
        ),
    ]

    top_tables: List[DbTableStat] = []
    for idx, row in enumerate(tables):
        r = float(row.get("reads") or 0)
        w = float(row.get("writes") or 0)
        total_ops = r + w
        top_tables.append(
            DbTableStat(
                id=f"tbl-{idx}",
                table_name=str(row.get("table_name") or "unknown"),
                reads=int(r),
                writes=int(w),
                inserts=int(row.get("inserts") or 0),
                updates=int(row.get("updates") or 0),
                deletes=int(row.get("deletes") or 0),
                live_rows=int(row.get("live_rows") or 0),
                size_bytes=int(row.get("size_bytes") or 0),
                size_label=_fmt_bytes(float(row.get("size_bytes") or 0)),
                share_pct=_share(total_ops, reads + writes),
                est_cost_usd=round(cost_per_hit * (r * 0.05 + w), 6),
            )
        )

    active_clients: List[DbClientHit] = []
    for idx, row in enumerate(clients):
        qs = row.get("query_start")
        active_clients.append(
            DbClientHit(
                id=f"live-{idx}",
                client_ip=str(row.get("client_ip") or "local"),
                db_user=row.get("db_user"),
                application_name=row.get("application_name"),
                state=row.get("state"),
                wait_event_type=row.get("wait_event_type"),
                query_preview=row.get("query_preview"),
                hit_count=1,
                last_seen=(
                    qs.astimezone(timezone.utc).isoformat()
                    if isinstance(qs, datetime)
                    else datetime.now(timezone.utc).isoformat()
                ),
                source="live",
            )
        )

    ip_clients: List[DbClientHit] = []
    for idx, (_ip, entry) in enumerate(
        sorted(_IP_SIGHTINGS.items(), key=lambda kv: kv[1]["hit_count"], reverse=True)
    ):
        apps = sorted(entry["applications"])
        users = sorted(entry["users"])
        ip_clients.append(
            DbClientHit(
                id=f"ip-{idx}",
                client_ip=str(entry["client_ip"]),
                db_user=", ".join(users) if users else None,
                application_name=", ".join(apps) if apps else None,
                state=", ".join(sorted(entry["states"])) if entry["states"] else None,
                query_preview=entry.get("last_query"),
                hit_count=int(entry["hit_count"]),
                first_seen=str(entry.get("first_seen")),
                last_seen=str(entry.get("last_seen")),
                est_cost_usd=round(cost_per_hit * int(entry["hit_count"]), 6),
                source="sampled",
            )
        )

    out = DbTelemetryOut(
        status=status,
        message=message,
        database_name=str(counters.get("datname") or ""),
        stats_reset_at=stats_reset_iso,
        plan_mtd_usd=plan_mtd,
        plan_monthly_usd=plan_monthly,
        cost_per_hit_usd=cost_per_hit,
        cost_per_1k_hits_usd=cost_per_1k_hits,
        reads_per_sec=round(rates["reads"], 3),
        writes_per_sec=round(rates["writes"], 3),
        hits_per_sec=round(rates["hits"], 3),
        kpis=kpis,
        top_tables=top_tables,
        active_clients=active_clients,
        ip_clients=ip_clients[:50],
        assumptions=[
            "Read/write counters come from pg_stat_database / pg_stat_user_tables (since stats_reset).",
            "Txn hits = xact_commit + xact_rollback for end-to-end DB transaction volume.",
            "Cost / hit = Supabase plan MTD ÷ txn hits (attribution model — Supabase does not bill per query).",
            "Client IPs are from live pg_stat_activity; sampled IPs accumulate while the API process runs.",
            "Pooler connections may show as the pooler IP (local / shared) rather than the end-user device.",
        ],
        generated_at=datetime.now(timezone.utc),
    )
    _CACHE = (now, out)
    return out
